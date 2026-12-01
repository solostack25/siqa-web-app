// Builds the Siqa Home tablet screens into one self-contained index.html.
// Runs during the Vercel build (see vercel.json), so siqa.us/device/ always has the
// current screens; the tablet app downloads them and keeps a copy for offline use.
//   node device/web/build.mjs [outDir]   (default: dist/device)
import { build } from "esbuild";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const out = path.resolve(root, process.argv[2] || "dist/device");

const r = await build({ entryPoints: [path.join(here, "src/app.js")], bundle: true, minify: true, format: "iife", target: "chrome100", write: false, nodePaths: [path.join(root, "node_modules")] });
const js = r.outputFiles[0].text;
const font = fs.readFileSync(path.join(root, "node_modules/@expo-google-fonts/inter-tight/800ExtraBold/InterTight_800ExtraBold.ttf")).toString("base64");
const version = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || String(Date.now())).slice(0, 12);
let html = fs.readFileSync(path.join(here, "src/index.template.html"), "utf8");
html = html.replace("__INTERTIGHT__", () => font).replace("__APPJS__", () => js);
html = `<!-- siqa-home ${version} -->\n` + html;
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "index.html"), html);
fs.writeFileSync(path.join(out, "version.txt"), version);
console.log("Siqa Home screens", version, (html.length / 1024).toFixed(0) + " KB →", path.relative(root, out));
