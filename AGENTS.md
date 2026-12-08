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
