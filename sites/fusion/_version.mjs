// Content-hash cache busting for the buildless runtime.
//
// Every relative reference to a local file ("./x.js", "./assets/y.svg", …) in
// index.html and the runtime JS/CSS gets `?v=<hash>` of the referenced file.
// Files are processed dependencies-first, so a change to a leaf module changes
// its importers' specifiers, and therefore their hashes, all the way up to
// index.html. Every importer of a module uses the same URL, which keeps the
// browser from instantiating two copies of one ES module.
//
//   node sites/fusion/_version.mjs          # rewrite references
//   node sites/fusion/_version.mjs --check  # fail if any reference is stale
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const check = process.argv.includes("--check");
const textFile = /\.(?:html|js|css)$/;
// A quoted or url()-wrapped "./path" with an optional existing ?v= query.
const reference = /(["'(])(\.\/[^"'()?#\s]+)(\?v=[^"')#\s]*)?(?=["')#])/g;

const rewritable = (file) => textFile.test(file) && !rel(file).startsWith("assets/vendor/");
const graph = new Map(); // absolute path -> Set of referenced absolute paths
function scan(file) {
  if (graph.has(file)) return;
  const deps = new Set();
  graph.set(file, deps);
  if (!rewritable(file)) return;
  for (const [, , path] of readFileSync(file, "utf8").matchAll(reference)) {
    const target = resolve(dirname(file), path);
    if (!existsSync(target)) throw new Error(`${rel(file)} references missing ${path}`);
    deps.add(target);
    scan(target);
  }
}
const rel = (file) => relative(root, file);
scan(join(root, "index.html"));

const hashes = new Map();
const visiting = new Set();
const stale = [];
function version(file) {
  if (hashes.has(file)) return hashes.get(file);
  if (visiting.has(file)) throw new Error(`Reference cycle through ${rel(file)}`);
  visiting.add(file);
  for (const dep of graph.get(file)) version(dep);
  let content = readFileSync(file);
  if (rewritable(file)) {
    const before = content.toString("utf8");
    const after = before.replace(reference, (match, open, path) => {
      const target = resolve(dirname(file), path);
      return `${open}${path}?v=${hashes.get(target)}`;
    });
    if (after !== before) {
      if (check) stale.push(rel(file));
      else writeFileSync(file, after);
    }
    content = Buffer.from(after);
  }
  const hash = createHash("sha256").update(content).digest("hex").slice(0, 8);
  hashes.set(file, hash);
  visiting.delete(file);
  return hash;
}
version(join(root, "index.html"));

if (check) {
  if (stale.length) {
    console.error(`FAIL: stale cache-busting references in ${stale.join(", ")}. Run node sites/fusion/_version.mjs`);
    process.exit(1);
  }
  console.log(`PASS: ${graph.size - 1} runtime files referenced with consistent content hashes.`);
} else {
  console.log(`Versioned ${graph.size - 1} runtime files referenced from index.html.`);
}
