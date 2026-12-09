import { defineConfig } from 'vite';
import { basename, join, resolve, extname } from 'node:path';
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { brotliCompressSync, gzipSync, constants as zlibConstants } from 'node:zlib';
import { spawnSync } from 'node:child_process';

function computeStaticAssetHash() {
  const hash = createHash('sha256');
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else {
        const st = statSync(full);
        hash.update(`${entry.name}:${st.size};`);
      }
    }
  };
  walk(resolve(import.meta.dirname, 'public', 'models'));
  walk(resolve(import.meta.dirname, 'public', 'textures'));
  return hash.digest('hex').slice(0, 8);
}

function buildServiceWorkerSource(cacheHash) {
  return `const CACHE_NAME = 'pjsy-static-${cacheHash}';
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('pjsy-static-') && k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const net = await fetch(req);
        if (net && net.status === 200) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(req, net.clone());
        }
        return net;
      } catch {
        const cached = await caches.match(req);
        return cached || Response.error();
      }
    })());
    return;
  }

  if (/\\/(assets|models|textures)\\//.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(req);
      if (hit) return hit;
      const net = await fetch(req);
      if (net && net.status === 200 && net.type === 'basic') {
        cache.put(req, net.clone());
      }
      return net;
    })());
  }
});
`;
}

function staticPrecompressPlugin() {
  const COMPRESSIBLE_EXTS = new Set(['.js', '.css', '.html', '.glb', '.hdr', '.json', '.svg']);
  return {
    name: 'static-precompress',
    apply: 'build',
    closeBundle() {
      const distDir = resolve(import.meta.dirname, 'dist');
      if (!existsSync(distDir)) return;

      // 1. Emit versioned zero-stale Service Worker (NetworkFirst HTML + CacheFirst 3D models/textures)
      const distDigest = createHash('sha256').update(computeStaticAssetHash());
      const assetsDir = join(distDir, 'assets');
      if (existsSync(assetsDir)) {
        for (const f of readdirSync(assetsDir).sort()) {
          if (!f.endsWith('.br') && !f.endsWith('.gz')) distDigest.update(f);
        }
      }
      const swHash = distDigest.digest('hex').slice(0, 10);
      writeFileSync(join(distDir, 'sw.js'), buildServiceWorkerSource(swHash));
      console.log(`[service-worker] Generated dist/sw.js (cache version: pjsy-static-${swHash}).`);

      let count = 0;
      let savedBrBytes = 0;
      const walk = (dir) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
            continue;
          }
          const ext = extname(entry.name).toLowerCase();
          if (!COMPRESSIBLE_EXTS.has(ext)) continue;
          const raw = readFileSync(full);
          if (raw.length < 1024) continue;
          const isBinaryAsset = ext === '.glb' || ext === '.hdr';
          const brQuality = isBinaryAsset ? 7 : 11;
          const br = brotliCompressSync(raw, {
            params: { [zlibConstants.BROTLI_PARAM_QUALITY]: brQuality },
          });
          const gz = gzipSync(raw, { level: 9 });
          if (br.length < raw.length * 0.95) {
            writeFileSync(`${full}.br`, br);
            savedBrBytes += raw.length - br.length;
          }
          if (gz.length < raw.length * 0.95) {
            writeFileSync(`${full}.gz`, gz);
          }
          count += 1;
        }
      };
      walk(distDir);
      console.log(
        `[static-precompress] Generated .br/.gz sidecars for ${count} assets (Brotli saves ${(savedBrBytes / 1048576).toFixed(2)} MB bandwidth).`
      );
    },
  };
}

function formaAutoBuildPlugin() {
  const formaDir = resolve(import.meta.dirname, 'forma');
  const scriptPath = resolve(import.meta.dirname, 'scripts', 'build-models.mjs');

  return {
    name: 'forma-auto-build',
    configureServer(server) {
      server.watcher.add(formaDir);

      const handleFormaChange = (filePath) => {
        if (!filePath.endsWith('.forma')) return;
        const name = basename(filePath, '.forma');
        server.config.logger.info(`[forma-auto-build] Rebuilding ${name}.glb...`, { timestamp: true });
        const res = spawnSync(process.execPath, [scriptPath, name], {
          cwd: import.meta.dirname,
          encoding: 'utf8',
        });
        if (res.status === 0) {
          server.config.logger.info(`[forma-auto-build] Built ${name}.glb cleanly.`, { timestamp: true });
          server.ws.send({ type: 'full-reload' });
        } else {
          server.config.logger.error(`[forma-auto-build] Failed ${name}.forma:\n${res.stderr || res.stdout}`);
        }
      };

      server.watcher.on('change', handleFormaChange);
      server.watcher.on('add', handleFormaChange);
    },
  };
}

function heroPreloadPlugin(assetVer) {
  return {
    name: 'hero-glb-preload',
    transformIndexHtml() {
      // Per modern-web-guidance (optimize-preload-priority): limit high-priority preloads to top 2 Hero GLBs
      // so the browser starts fetching the 2 largest critical 3D models in parallel with three-core.js!
      return [
        {
          tag: 'link',
          attrs: {
            rel: 'preload',
            as: 'fetch',
            href: `./models/dacheng_hall.glb?v=${assetVer}`,
            crossorigin: 'anonymous',
            fetchpriority: 'high',
          },
          injectTo: 'head',
        },
        {
          tag: 'link',
          attrs: {
            rel: 'preload',
            as: 'fetch',
            href: `./models/modern_changyuan_pavilion.glb?v=${assetVer}`,
            crossorigin: 'anonymous',
            fetchpriority: 'high',
          },
          injectTo: 'head',
        },
      ];
    },
  };
}

const ASSET_VERSION = computeStaticAssetHash();

export default defineConfig({
  base: './',
  define: {
    __ASSET_VERSION__: JSON.stringify(ASSET_VERSION),
  },
  plugins: [heroPreloadPlugin(ASSET_VERSION), formaAutoBuildPlugin(), staticPrecompressPlugin()],
  build: {
    target: 'esnext',
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 620,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples')) return 'three-addons';
          if (id.includes('node_modules/three')) return 'three-core';
          if (id.includes('node_modules')) return 'vendor';
        },
      },
    },
  },
  server: {
    port: 5174,
    host: '127.0.0.1',
    watch: {
      ignored: ['**/.cache/**', '**/.tools/**', '**/blender_previews/**', '**/forma/staged/**'],
    },
  },
});
