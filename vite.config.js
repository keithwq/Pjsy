import { defineConfig } from 'vite';
import { basename, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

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

export default defineConfig({
  base: './',
  plugins: [formaAutoBuildPlugin()],
  build: {
    target: 'esnext',
    outDir: 'dist',
    assetsInlineLimit: 0,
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
  },
});
