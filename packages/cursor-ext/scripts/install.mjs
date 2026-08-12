import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const id = `${pkg.publisher}.${pkg.name}`;
const relativeLocation = `${id}-${pkg.version}`;
const target = join(homedir(), ".cursor", "extensions", relativeLocation);

if (!existsSync(join(root, "dist", "extension.js"))) {
  console.error("dist/extension.js missing — run npm run build first");
  process.exit(1);
}

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(join(root, "package.json"), join(target, "package.json"));
cpSync(join(root, "dist"), join(target, "dist"), { recursive: true });
writeFileSync(
  join(target, "INSTALL.txt"),
  "Installed by streamdeck-ai. Reload the Cursor window after install.\n",
  "utf8",
);

const manifestPath = join(homedir(), ".cursor", "extensions", "extensions.json");
let manifest = [];
if (existsSync(manifestPath)) {
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch {
    manifest = [];
  }
}
if (!Array.isArray(manifest)) {
  manifest = [];
}
manifest = manifest.filter((entry) => entry?.identifier?.id !== id);
manifest.push({
  identifier: { id },
  version: pkg.version,
  location: {
    $mid: 1,
    path: target,
    scheme: "file",
  },
  relativeLocation,
  metadata: {
    installedTimestamp: Date.now(),
    pinned: false,
    source: "vsix",
  },
});
writeFileSync(manifestPath, JSON.stringify(manifest), "utf8");

console.log(`Installed to ${target}`);
console.log("Reload Cursor window (Developer: Reload Window) to activate.");
