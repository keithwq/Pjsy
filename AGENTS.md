# Workspace Rules — Suzhou Pingjiang / Changzhou County School Digital Twin

## Mandatory Auto-Build Rule
- **Always build automatically on task completion or character/model updates:**
  - Whenever any task is completed, or whenever any `.forma` character/architecture script (`forma/*.forma`) or frontend source file (`src/**`, `index.html`) is created or modified, run the full build command before concluding:
    ```powershell
    npm run build
    ```
    (`npm run build` executes `node scripts/build-models.mjs && vite build`, validating all `.forma` files with `--strict` watertight manifold checks, updating `public/models/*.glb`, and building `dist/`).
  - Verify `npm run build` exits with code `0` (`WT=ok NM=0` for all models and clean Vite bundle) and report the build result.
  - During `npm run dev` (`http://127.0.0.1:5174/`), Vite's `forma-auto-build` plugin automatically rebuilds any saved `.forma` character or building script into `public/models/<name>.glb` and triggers a browser reload.

## Production Deployment Rule (`https://aibrain.wiki/pjsy/`)
- **Do NOT ask the user how to deploy** — production deployment is already configured via SSH host alias `aibrain.wiki`:
  - **Public URL**: `https://aibrain.wiki/pjsy/`
  - **SSH Host Alias**: `aibrain.wiki` (configured in `~/.ssh/config`)
  - **Remote Web Root**: `/var/www/pjsy` (direct contents of local `dist/`, including `.br`/`.gz` sidecars and `sw.js`)
  - **Remote Nginx Config**: `/etc/nginx/snippets/pjsy.conf` (included by `/etc/nginx/sites-enabled/huiyilu-only`, with `brotli_static on` & `gzip_static on`)
- **Standard Push & Deploy Procedure** (after `npm run build` passes):
  1. Commit and push source/model changes to `origin main`.
  2. Package `dist/` and upload with legacy SCP (`scp -O`, required on Windows OpenSSH) then atomically swap `/var/www/pjsy`:
     ```powershell
     tar -czf $env:TEMP\pjsy-dist.tar.gz -C d:\games\Pjsy\dist .
     scp -O $env:TEMP\pjsy-dist.tar.gz aibrain.wiki:/tmp/pjsy-dist.tar.gz
     ssh aibrain.wiki "set -e; rm -rf /tmp/pjsy-staging; mkdir -p /tmp/pjsy-staging; tar -xzf /tmp/pjsy-dist.tar.gz -C /tmp/pjsy-staging; chmod -R a+rX /tmp/pjsy-staging; sudo rm -rf /var/www/pjsy.bak-prev; sudo mv /var/www/pjsy /var/www/pjsy.bak-prev; sudo mv /tmp/pjsy-staging /var/www/pjsy; sudo chown -R ubuntu:ubuntu /var/www/pjsy; rm -f /tmp/pjsy-dist.tar.gz; sudo nginx -t && sudo systemctl reload nginx"
     ```
  3. Verify `https://aibrain.wiki/pjsy/` (`200 OK`, `Content-Encoding: br`), `https://aibrain.wiki/pjsy/sw.js` cache version, and updated JS/CSS/GLB assets.
