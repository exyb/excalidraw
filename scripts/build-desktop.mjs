// One-command Linux amd64 desktop build:
//   1. prepare inputs (.env.desktop, frontend build, Node sidecar)
//   2. build the deb bundle (reliable)
//   3. build the AppImage bundle, with a fallback that packages the already
//      generated AppDir directly when linuxdeploy's dependency scan trips over
//      unrelated libraries installed on the host (e.g. vendor-provided copies
//      in /usr/lib that reference libraries no longer shipped by the distro).
//
// The AppImage fallback needs an AppImage type2 runtime. appimagetool tries to
// download it from GitHub on every run, which fails on offline / restricted
// networks, so we reuse a runtime that is already on disk:
//   - EXCALIDRAW_APPIMAGE_RUNTIME, if set
//   - a cached copy under ~/.cache/excalidraw-desktop/
//   - the runtime embedded in the linuxdeploy AppImage plugin itself, which is
//     built with the same appimagetool generation (and therefore supports the
//     same squashfs compression).
//
// Usage:  node scripts/build-desktop.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const tauriDir = path.join(root, "src-tauri");
const triple = execFileSync("rustc", ["--print", "host-tuple"], {
  encoding: "utf8",
}).trim();
const bundleRoot = path.join(tauriDir, "target", triple, "release", "bundle");
const appImageName = "Excalidraw-x86_64.AppImage";
const runtimeCache = path.join(
  os.homedir(),
  ".cache",
  "excalidraw-desktop",
  "runtime-x86_64",
);

function run(cmd, args, cwd) {
  execFileSync(cmd, args, { cwd: cwd || root, stdio: "inherit", shell: false });
}

// Prefer the workspace-local CLI so the build does not depend on a globally
// installed `tauri`, then fall back to PATH.
function resolveTauriBin() {
  const local = path.join(
    root,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tauri.cmd" : "tauri",
  );
  return fs.existsSync(local) ? local : "tauri";
}

function tauriBuild(bundles) {
  return execFileSync(
    resolveTauriBin(),
    ["build", "--target", triple, "--bundles", bundles],
    { cwd: tauriDir, stdio: "inherit", shell: false },
  );
}

// An AppImage is `<ELF runtime><squashfs><signature>`, and the squashfs offset
// is simply the runtime length. Searching for the squashfs magic and then
// validating the superblock tells us exactly how long the runtime is.
function findSquashfsOffset(file) {
  const size = fs.statSync(file).size;
  const readSize = Math.min(size, 4 * 1024 * 1024);
  const fd = fs.openSync(file, "r");
  const head = Buffer.allocUnsafe(readSize);
  try {
    fs.readSync(fd, head, 0, readSize, 0);
  } finally {
    fs.closeSync(fd);
  }

  const blockSizes = new Set([4096, 16384, 65536, 131072, 262144, 1048576]);
  let idx = head.indexOf("hsqs", 0, "latin1");
  while (idx >= 0) {
    if (idx + 96 <= head.length) {
      const blockSize = head.readUInt32LE(idx + 12);
      const compression = head.readUInt16LE(idx + 20);
      const bytesUsed = Number(head.readBigUInt64LE(idx + 40));
      if (
        blockSizes.has(blockSize) &&
        compression >= 1 &&
        compression <= 6 &&
        bytesUsed > 0 &&
        bytesUsed <= size
      ) {
        return idx;
      }
    }
    idx = head.indexOf("hsqs", idx + 4, "latin1");
  }
  return -1;
}

function sliceFile(src, dest, bytes) {
  const inFd = fs.openSync(src, "r");
  const outFd = fs.openSync(dest, "w", 0o755);
  try {
    const buf = Buffer.allocUnsafe(1024 * 1024);
    let remaining = bytes;
    while (remaining > 0) {
      const want = Math.min(remaining, buf.length);
      const read = fs.readSync(inFd, buf, 0, want, null);
      if (read <= 0) {
        throw new Error(`Unexpected end of file while reading ${src}`);
      }
      fs.writeSync(outFd, buf, 0, read);
      remaining -= read;
    }
  } finally {
    fs.closeSync(inFd);
    fs.closeSync(outFd);
  }
  fs.chmodSync(dest, 0o755);
}

function resolveAppImageRuntime(pluginArchive) {
  const fromEnv = process.env.EXCALIDRAW_APPIMAGE_RUNTIME;
  if (fromEnv) {
    if (!fs.existsSync(fromEnv)) {
      throw new Error(
        `EXCALIDRAW_APPIMAGE_RUNTIME points at a missing file: ${fromEnv}`,
      );
    }
    return fromEnv;
  }

  if (fs.existsSync(runtimeCache)) {
    return runtimeCache;
  }

  const offset = fs.existsSync(pluginArchive)
    ? findSquashfsOffset(pluginArchive)
    : -1;
  if (offset <= 0) {
    return null;
  }

  fs.mkdirSync(path.dirname(runtimeCache), { recursive: true });
  sliceFile(pluginArchive, runtimeCache, offset);
  console.log(
    `Reusing AppImage runtime from the linuxdeploy plugin (${offset} bytes) -> ${runtimeCache}`,
  );
  return runtimeCache;
}

// Unpack the linuxdeploy AppImage plugin so we can call its bundled
// appimagetool directly with `--runtime-file`.
function extractAppImageTool(pluginArchive) {
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), "excalidraw-appimage-"));
  execFileSync(pluginArchive, ["--appimage-extract"], {
    cwd: dest,
    stdio: "ignore",
    env: { ...process.env, APPIMAGE_EXTRACT_AND_RUN: "1" },
  });

  const candidates = [
    path.join(
      dest,
      "squashfs-root",
      "appimagetool-prefix",
      "usr",
      "bin",
      "appimagetool",
    ),
    path.join(dest, "squashfs-root", "usr", "bin", "appimagetool"),
  ];
  const tool = candidates.find((candidate) => fs.existsSync(candidate));
  if (!tool) {
    throw new Error("appimagetool not found inside the linuxdeploy plugin");
  }
  return tool;
}

function bundleAppImageFallback() {
  const appimageDir = path.join(bundleRoot, "appimage");
  const appDir = path.join(appimageDir, "Excalidraw.AppDir");
  const plugin = path.join(
    appimageDir,
    "tools",
    "linuxdeploy-plugin-appimage.AppImage",
  );

  if (!fs.existsSync(appDir) || !fs.existsSync(plugin)) {
    throw new Error(
      "AppImage fallback unavailable: AppDir or appimage plugin missing",
    );
  }

  // appimagetool requires world-readable files and an executable AppRun.
  execFileSync("chmod", ["-R", "a+rX", appDir], { stdio: "inherit" });
  execFileSync("chmod", ["a+rx", path.join(appDir, "AppRun")], {
    stdio: "inherit",
  });

  const runtime = resolveAppImageRuntime(plugin);

  if (runtime) {
    const appimagetool = extractAppImageTool(plugin);
    execFileSync(
      appimagetool,
      ["--runtime-file", runtime, "-n", appDir, appImageName],
      {
        cwd: appimageDir,
        stdio: "inherit",
        env: { ...process.env, ARCH: "x86_64" },
      },
    );
    return;
  }

  // No local runtime: let the plugin run appimagetool as-is, which downloads
  // the runtime (requires network access to github.com).
  execFileSync(plugin, ["--appdir", appDir], {
    cwd: appimageDir,
    stdio: "inherit",
    env: { ...process.env, ARCH: "x86_64", APPIMAGE_EXTRACT_AND_RUN: "1" },
  });
}

function report() {
  const found = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "tools" || entry.name.endsWith(".AppDir")) continue;
        walk(full);
      } else if (/\.(AppImage|deb)$/.test(entry.name)) {
        found.push(full);
      }
    }
  };
  walk(bundleRoot);

  if (!found.length) {
    console.error("No bundles produced.");
    process.exit(1);
  }
  console.log("\nBundles:");
  for (const file of found) {
    const size = (fs.statSync(file).size / (1024 * 1024)).toFixed(1);
    console.log(`  ${path.relative(root, file)} (${size} MiB)`);
  }
}

console.log("== preparing desktop inputs ==");
run(process.execPath, [path.join(root, "scripts", "prepare-desktop.mjs")]);

console.log("\n== building deb ==");
tauriBuild("deb");

console.log("\n== building AppImage ==");
let appImageOk = true;
try {
  tauriBuild("appimage");
} catch {
  appImageOk = false;
  console.warn(
    "\nAppImage bundling failed; retrying by packaging the generated AppDir directly.",
  );
}

const appImagePath = path.join(bundleRoot, "appimage", appImageName);

if (!appImageOk || !fs.existsSync(appImagePath)) {
  try {
    bundleAppImageFallback();
  } catch (error) {
    console.error(`AppImage fallback also failed: ${error.message}`);
  }
}

report();

// A silent AppImage failure used to look like a successful build because the
// deb bundle exists; make it explicit instead.
if (!fs.existsSync(appImagePath)) {
  console.error(
    `\nAppImage was not produced: ${path.relative(root, appImagePath)}\n` +
      "If appimagetool cannot download its runtime, set EXCALIDRAW_APPIMAGE_RUNTIME\n" +
      "to a local AppImage type2 runtime (x86_64) and re-run the build.",
  );
  process.exitCode = 1;
}
