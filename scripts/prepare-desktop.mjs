// Prepares all inputs needed by `tauri build`:
//   1. .env.desktop pointing the frontend at the bundled local AI server
//   2. a production frontend build in excalidraw-app/build
//   3. the Node sidecar binary named with this host's target triple
//
// Run from anywhere:  node scripts/prepare-desktop.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const run = (cmd, args, cwd) =>
  execFileSync(cmd, args, { cwd: cwd || root, stdio: "inherit", shell: false });

const nodeBin = process.platform === "win32" ? "node.exe" : "node";

function runNodeScript(script) {
  run(process.execPath, [path.join(root, "scripts", script)]);
}

function prepareEnv() {
  runNodeScript("sync-desktop-env.mjs");
}

function buildFrontend() {
  const appDir = path.join(root, "excalidraw-app");
  const target = path.join(appDir, "build");
  const vite = path.join(root, "node_modules", ".bin", "vite");

  // Build straight into the configured `build` outDir (vite empties it first) so
  // the app and the sitemap plugin, which also targets `build`, stay in sync.
  run(vite, ["build", "--mode", "desktop"], appDir);

  if (!fs.existsSync(path.join(target, "index.html"))) {
    throw new Error(`Frontend build did not produce ${target}/index.html`);
  }
  console.log(`Frontend ready at ${path.relative(root, target)}`);
}

function prepareSidecar() {
  const triple = execFileSync("rustc", ["--print", "host-tuple"], {
    encoding: "utf8",
  }).trim();
  if (!triple) {
    throw new Error("Could not determine Rust host triple");
  }

  const binaries = path.join(root, "src-tauri", "binaries");
  fs.mkdirSync(binaries, { recursive: true });
  const source = process.execPath;
  const ext = process.platform === "win32" ? ".exe" : "";
  const target = path.join(
    binaries,
    `excalidraw-ai-node-${triple}${ext}`,
  );

  fs.copyFileSync(source, target);
  fs.chmodSync(target, 0o755);
  console.log(`Sidecar ready: ${path.relative(root, target)} (${triple})`);
}

prepareEnv();
buildFrontend();
prepareSidecar();
console.log("Desktop inputs prepared. Run `tauri build` in src-tauri/ next.");
