# Desktop app (Tauri, Linux amd64)

The desktop build wraps the web app in a [Tauri v2](https://v2.tauri.app/) window and bundles a local AI backend so the app works without a separate server process.

```
┌──────────────────────────────┐
│ Tauri window (WebKitGTK)     │
│   excalidraw-app/build       │  ← frontend, built with `--mode desktop`
└──────────────┬───────────────┘
               │ fetch http://127.0.0.1:3016
┌──────────────▼───────────────┐
│ sidecar: node index.mjs      │  ← spawns on startup, killed on exit
│   resources/ai-server/       │
└──────────────────────────────┘
```

## Prerequisites

- Rust toolchain (`rustup`), plus the Tauri Linux system dependencies (`libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `librsvg2-dev`, `libayatana-appindicator3-dev`, …).
- `pnpm install` at the repo root (the frontend build and the `tauri` CLI come from `node_modules`).
- Node.js on `PATH` — the sidecar binary is a copy of the Node executable that runs the build.

## Build

```bash
pnpm desktop:build
```

This runs `scripts/build-desktop.mjs`, which:

1. `scripts/sync-desktop-env.mjs` — writes `.env.desktop` from `.env.production`, pointing `VITE_APP_AI_BACKEND` at `http://127.0.0.1:3016`.
2. Builds the frontend with `vite build --mode desktop` into `excalidraw-app/build`.
3. Copies the current Node executable to `src-tauri/binaries/excalidraw-ai-node-<host-triple>` (Tauri requires sidecars to carry the target triple in their filename).
4. Bundles `deb` and `appimage`.

Artifacts land in `src-tauri/target/<host-triple>/release/bundle/`:

| Bundle   | Path                                         |
| -------- | -------------------------------------------- |
| deb      | `bundle/deb/Excalidraw_<version>_amd64.deb`  |
| AppImage | `bundle/appimage/Excalidraw-x86_64.AppImage` |

`pnpm desktop:prepare` runs only steps 1–3, and `pnpm desktop:dev` runs `tauri dev` against the prepared build.

## How the backend is wired

- `src-tauri/tauri.conf.json` declares `resources: { "../ai-server": "ai-server" }`, so the server files land in `<resource_dir>/ai-server/`.
- `src-tauri/src/lib.rs` resolves `ai-server/index.mjs` under `BaseDirectory::Resource`, spawns the `excalidraw-ai-node` sidecar with `PORT=3016` and `EXCALIDRAW_AI_DATA_DIR=<app_data_dir>`, and keeps the child handle so the process is killed when the app exits (an orphaned server would keep holding the port).
- Scenes written by the AI backend live in the platform app-data directory, not next to the bundled resources (which are read-only inside an AppImage).

## AppImage packaging fallback

`linuxdeploy` scans the host for shared-library dependencies and aborts if any library it finds references something the distro no longer ships — for example a vendor-provided `libgdk_pixbuf` under `/usr/lib/vmware/lib/` that links against `libcroco-0.6.so.3`. The failure is environmental, and the AppDir itself is already complete at that point, so `build-desktop.mjs` retries by packaging the generated AppDir directly with the `appimagetool` bundled inside `linuxdeploy-plugin-appimage`.

`appimagetool` normally downloads its AppImage type2 runtime from GitHub on every run, which fails on offline or restricted networks. The fallback therefore reuses a runtime that is already on disk, in this order:

1. `EXCALIDRAW_APPIMAGE_RUNTIME` (explicit path to an x86_64 type2 runtime),
2. `~/.cache/excalidraw-desktop/runtime-x86_64` (cache written by a previous build),
3. the runtime embedded in `tools/linuxdeploy-plugin-appimage.AppImage` itself — the plugin is an AppImage, so its first _N_ bytes are a type2 runtime of the same generation as its bundled `appimagetool`, and _N_ is simply the squashfs offset.

The cached runtime is a plain slice of an AppImage: `<ELF runtime><squashfs>`, where the squashfs starts with the `hsqs` magic. Slicing at the wrong offset produces a truncated ELF that segfaults at startup, so the offset is validated against the squashfs superblock (block size, compression id, `bytes_used`) before it is reused.

If no runtime can be found, the plugin is invoked as-is (which downloads the runtime). A missing AppImage now fails the build with a non-zero exit code instead of being reported as a successful run just because the deb exists.
