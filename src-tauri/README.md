# Excalidraw Desktop (Tauri)

This directory holds the Tauri 2 shell that packages the web app as a Linux amd64
desktop application, together with a bundled Node sidecar that serves the AI
backend on `127.0.0.1:3016`.

Build instructions, runtime wiring and packaging notes live in
[`../DESKTOP.md`](../DESKTOP.md).

Quick reference:

```bash
pnpm desktop:build   # deb + AppImage
pnpm desktop:dev     # run against a prepared build
```
