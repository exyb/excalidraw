// Generates .env.desktop from .env.production with the AI backend pointed at
// the local sidecar server bundled in the desktop app. Run before building the
// frontend for Tauri so the env file never drifts from the production defaults.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const source = path.join(root, ".env.production");
const target = path.join(root, ".env.desktop");

const content = fs.readFileSync(source, "utf8");
const patched = content.replace(
  /^VITE_APP_AI_BACKEND=.*$/m,
  // 127.0.0.1 rather than localhost: the sidecar binds 127.0.0.1, and on hosts
  // where localhost resolves to ::1 first this avoids a failed connect attempt.
  "VITE_APP_AI_BACKEND=http://127.0.0.1:3016",
);

if (patched === content && !content.includes("VITE_APP_AI_BACKEND=")) {
  throw new Error("VITE_APP_AI_BACKEND not found in .env.production");
}

fs.writeFileSync(target, patched);
console.log(`Wrote ${path.relative(root, target)}`);
