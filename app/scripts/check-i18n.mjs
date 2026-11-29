// Lists UI strings without an Arabic entry: every tr("...") call in app/ and components/, plus Persian literals
// that are not wrapped at all. Usage: node scripts/check-i18n.mjs [--list]   (exit 1 when something is missing)
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");
const PERSIAN = /[؀-ۿ]/;
const SKIP = new Set(["فارسی", "ی"]); // language name; the shop-logo letter
// Left in Persian on purpose: the invoice sheet and the barcode label (printed documents).
const PRINTED = new Set(["components/screens/InvoiceScreen.tsx", "components/Barcode.tsx", "app/layout.tsx", "app/manifest.ts"]);

const arSrc = fs.readFileSync(path.join(root, "lib/i18n-ar.ts"), "utf8");
const dict = new Map();
for (const m of arSrc.matchAll(/^ {2}("(?:[^"\\]|\\.)*"): ("(?:[^"\\]|\\.)*"),$/gm)) dict.set(JSON.parse(m[1]), JSON.parse(m[2]));

const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== "node_modules" && e.name !== "out" && e.name !== ".next") walk(p); }
    else if (/\.tsx?$/.test(p)) files.push(p);
  }
})(root);

const used = new Set();
const missing = new Map();
const unwrapped = [];
const holders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

for (const file of files) {
  const rel = path.relative(root, file);
  if (!/^(app|components)\//.test(rel) || rel.startsWith("scripts/")) continue;
  const printed = PRINTED.has(rel);
  const src = fs.readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const line = (n) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
  // Strings passed to <Placeholder> are translated inside it; a statement marked `i18n:tr` is translated where it is rendered.
  const viaWrapper = (n) => {
    for (let a = n.parent; a; a = a.parent) {
      if ((ts.isJsxOpeningElement(a) || ts.isJsxSelfClosingElement(a)) && a.tagName.getText() === "Placeholder") return true;
      if (ts.isVariableStatement(a) && /i18n:tr/.test(a.getFullText())) return true;
    }
    return false;
  };
  const kept = (n) => { for (let a = n.parent; a; a = a.parent) if (ts.isVariableStatement(a) && /i18n:keep/.test(a.getFullText().slice(0, 200))) return true; return false; };
  // Variant lookups (vid/pk/line) and seeded names use the stored data values, which stay in Persian.
  const dataValue = (n) => { for (let a = n.parent; a; a = a.parent) if (ts.isCallExpression(a) && ts.isIdentifier(a.expression) && ["vid", "pk", "line"].includes(a.expression.text)) return true; return ts.isPropertyAssignment(n.parent) && n.parent.name.getText() === "name"; };
  const callArg = (n) => n.parent && ts.isCallExpression(n.parent) && ts.isIdentifier(n.parent.expression) && n.parent.expression.text === "tr" && n.parent.arguments[0] === n;
  (function visit(n) {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      if (callArg(n)) {
        used.add(n.text);
        const ar = dict.get(n.text);
        if (ar === undefined) missing.set(n.text, rel);
        else if (holders(ar) !== holders(n.text)) missing.set(n.text, `${rel} (placeholders differ)`);
      } else if (PERSIAN.test(n.text) && !SKIP.has(n.text) && !ts.isImportDeclaration(n.parent) && viaWrapper(n)) {
        used.add(n.text);
        const ar = dict.get(n.text);
        if (ar === undefined) missing.set(n.text, rel);
      } else if (PERSIAN.test(n.text) && dataValue(n)) {
        // stored data, not UI text
      } else if (PERSIAN.test(n.text) && !SKIP.has(n.text) && !ts.isImportDeclaration(n.parent) && !kept(n)) {
        if (!printed) unwrapped.push(`${rel}:${line(n)} ${JSON.stringify(n.text.slice(0, 50))}`);
      }
    } else if (ts.isJsxText(n) && PERSIAN.test(n.text) && !SKIP.has(n.text.trim())) {
      if (!printed) unwrapped.push(`${rel}:${line(n)} jsx ${JSON.stringify(n.text.trim().slice(0, 50))}`);
    } else if (ts.isTemplateExpression(n) && !kept(n) && PERSIAN.test([n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(""))) {
      if (!printed) unwrapped.push(`${rel}:${line(n)} template ${JSON.stringify(n.getText().slice(0, 50))}`);
    }
    ts.forEachChild(n, visit);
  })(sf);
}
const unused = [...dict.keys()].filter((k) => !used.has(k));
console.log(`tr() strings: ${used.size}, Arabic entries: ${dict.size}, missing: ${missing.size}, unused entries: ${unused.length}, Persian literals not wrapped in tr(): ${unwrapped.length}`);
if (process.argv.includes("--list")) {
  for (const [k, f] of missing) console.log(`MISSING ${f}: ${JSON.stringify(k)}`);
  for (const u of unwrapped) console.log(`UNWRAPPED ${u}`);
  for (const k of unused) console.log(`UNUSED ${JSON.stringify(k)}`);
}
process.exit(missing.size ? 1 : 0);
