import { defineConfig } from 'vite';
import { basename, join, resolve, extname } from 'node:path';
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { brotliCompressSync, gzipSync, constants as zlibConstants } from 'node:zlib';
import { spawnSync } from 'node:child_process';

function computeStaticAssetManifest() {
  const globalHash = createHash('sha256');
  const files = {};
  const publicDir = resolve(import.meta.dirname, 'public');
  const walk = (dir, relBase) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(full, rel);
      } else {
        const raw = readFileSync(full);
        const fileHash = createHash('sha256').update(raw).digest('hex').slice(0, 8);
        files[rel] = fileHash;
        globalHash.update(`${rel}:${fileHash};`);
      }
    }
  };
  walk(join(publicDir, 'models'), 'models');
  walk(join(publicDir, 'textures'), 'textures');
  walk(join(publicDir, 'gift'), 'gift');
  return {
    globalVer: globalHash.digest('hex').slice(0, 8),
    files,
  };
}

function buildServiceWorkerSource(shellHash) {
  return `const SHELL_CACHE = 'pjsy-shell-${shellHash}';
const MEDIA_CACHE = 'pjsy-media-v1';
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => (k.startsWith('pjsy-static-') || (k.startsWith('pjsy-shell-') && k !== SHELL_CACHE)))
        .map((k) => caches.delete(k))
    );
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
          caches.open(SHELL_CACHE).then((cache) => cache.put(req, net.clone())).catch(() => {});
        }
        return net;
      } catch {
        try {
          const cached = await caches.match(req);
          if (cached) return cached;
        } catch {
          // Ignore Cache Storage errors in restricted profiles
        }
        return Response.error();
      }
    })());
    return;
  }

  const isMedia = /\\/(models|textures|gift)\\//.test(url.pathname);
  const isAsset = /\\/assets\\//.test(url.pathname);
  if (isMedia || isAsset) {
    const targetCacheName = isMedia ? MEDIA_CACHE : SHELL_CACHE;
    event.respondWith((async () => {
      let cache = null;
      try {
        cache = await caches.open(targetCacheName);
        const hit = await cache.match(req);
        if (hit) return hit;
      } catch {
        cache = null;
      }
      const net = await fetch(req);
      if (cache && net && net.status === 200 && net.type === 'basic') {
        cache.put(req, net.clone()).catch(() => {});
      }
      return net;
    })());
  }
});
`;
}

function staticPrecompressPlugin(assetManifest) {
  const COMPRESSIBLE_EXTS = new Set(['.js', '.css', '.html', '.glb', '.hdr', '.json', '.svg']);
  return {
    name: 'static-precompress',
    apply: 'build',
    closeBundle() {
      const distDir = resolve(import.meta.dirname, 'dist');
      if (!existsSync(distDir)) return;

      // 1. Emit split-cache Service Worker (shell cache per JS/CSS build + persistent per-file versioned media cache)
      const shellDigest = createHash('sha256');
      const assetsDir = join(distDir, 'assets');
      if (existsSync(assetsDir)) {
        for (const f of readdirSync(assetsDir).sort()) {
          if (!f.endsWith('.br') && !f.endsWith('.gz')) shellDigest.update(f);
        }
      }
      const htmlPath = join(distDir, 'index.html');
      if (existsSync(htmlPath)) shellDigest.update(readFileSync(htmlPath));
      const swHash = shellDigest.digest('hex').slice(0, 10);
      writeFileSync(join(distDir, 'sw.js'), buildServiceWorkerSource(swHash));
      console.log(`[service-worker] Generated dist/sw.js (shell: pjsy-shell-${swHash}, media: pjsy-media-v1, ${Object.keys(assetManifest.files).length} versioned files).`);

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

function heroPreloadPlugin(assetManifest) {
  const tier1Models = [
    'dacheng_hall',
    'panchi_bridge',
    'ginkgo_tree',
    'char_modern_student_m',
    'char_modern_student_f',
    'modern_south_gate',
    'modern_changyuan_pavilion',
    'modern_campus_buildings',
    'modern_academic_wing',
    'modern_runde_hall',
    'modern_library_hall',
  ];
  return {
    name: 'hero-glb-preload',
    transformIndexHtml() {
      // Inject at head-prepend with setTimeout(0) so the HTML parser queues <script type="module">,
      // <link rel="modulepreload">, and <link rel="stylesheet"> FIRST (<1ms), then immediately starts
      // critical first-station GLB fetches at default priority without crowding JS/CSS!
      const entries = tier1Models.map((n) => [n, assetManifest.files[`models/${n}.glb`] || assetManifest.globalVer]);
      const code =
        `window.__pjsyHeroBuffers={};` +
        `setTimeout(function(){${JSON.stringify(entries)}.forEach(function(e){` +
        `window.__pjsyHeroBuffers[e[0]]=fetch('./models/'+e[0]+'.glb?v='+e[1])` +
        `.then(function(r){return r.ok?r.arrayBuffer():null;}).catch(function(){return null;});` +
        `});},0);`;
      return [
        {
          tag: 'script',
          children: code,
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

const ASSET_MANIFEST = computeStaticAssetManifest();

export default defineConfig({
  base: './',
  define: {
    __ASSET_VERSION__: JSON.stringify(ASSET_MANIFEST.globalVer),
    __ASSET_VERSIONS__: JSON.stringify(ASSET_MANIFEST.files),
  },
  plugins: [
    heroPreloadPlugin(ASSET_MANIFEST),
    formaAutoBuildPlugin(),
    staticPrecompressPlugin(ASSET_MANIFEST),
  ],
  build: {
    target: ['es2022', 'safari15.4', 'chrome105'],
    outDir: 'dist',
    emptyOutDir: true,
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
