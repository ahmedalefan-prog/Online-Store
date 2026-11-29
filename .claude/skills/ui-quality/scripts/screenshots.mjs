#!/usr/bin/env node
// Phone screenshots + automated UI checks for visual review.
// Usage: node screenshots.mjs --base http://localhost:3000 --config docs/ui-routes.json --out reports/screenshots
//        [--query "lock=off"]   appended to every path (e.g. to skip an app-open lock gate)
//        [--viewport-only]      capture the visible screen instead of the full page (needed to judge fixed/glass bars)
// Run from a folder where `playwright` resolves (e.g. app/ with playwright in devDependencies).
import { chromium } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const base = arg("base", "http://localhost:3000").replace(/\/$/, "");
const configPath = arg("config", "docs/ui-routes.json");
const outDir = arg("out", "reports/screenshots");
const MIN_TARGET = 44;
const extraQuery = arg("query", "");
const viewportOnly = process.argv.includes("--viewport-only");
const withQuery = (p) => (extraQuery ? p + (p.includes("?") ? "&" : "?") + extraQuery : p);

const config = JSON.parse(await fs.readFile(configPath, "utf8"));
const allViewports = config.viewports ?? [{ name: "phone", width: 390, height: 844 }];
// Pages capture only the first viewport unless they set "allViewports": true.
const viewportsFor = (pg) => (pg.allViewports ? allViewports : allViewports.slice(0, 1));
const schemes = config.colorSchemes ?? ["light"];
await fs.mkdir(outDir, { recursive: true });

// Runs inside the page.
function inspectPage(minTarget) {
  const issues = [];
  const html = document.documentElement;
  if (html.getAttribute("dir") !== "rtl") issues.push({ check: "rtl", detail: `<html dir="${html.getAttribute("dir")}">` });
  if (html.scrollWidth > html.clientWidth + 1) {
    issues.push({ check: "overflow-x", detail: `content ${html.scrollWidth}px wider than viewport ${html.clientWidth}px` });
  }
  const describe = (el) => {
    const text = (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
    return `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""} "${text}"`;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
  };
  const interactive = document.querySelectorAll(
    'button, [role="button"], a[href], input:not([type="hidden"]), select, textarea, [role="switch"], [role="tab"]',
  );
  for (const el of interactive) {
    if (!visible(el)) continue;
    // Inline links inside running text are exempt from the target-size rule.
    if (el.tagName === "A" && el.closest("p, li") && !el.closest("nav")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < minTarget || r.height < minTarget) {
      issues.push({ check: "tap-target", detail: `${describe(el)} is ${Math.round(r.width)}x${Math.round(r.height)}px` });
    }
    const name = (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || "").trim();
    const labelled = el.labels && el.labels.length > 0;
    if (!name && !labelled && !el.getAttribute("aria-labelledby")) {
      issues.push({ check: "accessible-name", detail: `${describe(el)} has no accessible name` });
    }
  }
  // A page whose stylesheet failed to build or load still renders text, so it can look "fine" to a build check.
  const countRules = (list) => {
    let n = 0;
    for (const rule of list) n += 1 + (rule.cssRules ? countRules(rule.cssRules) : 0); // @layer/@media nest rules
    return n;
  };
  let cssRules = 0;
  for (const sheet of document.styleSheets) {
    try {
      cssRules += countRules(sheet.cssRules);
    } catch {
      /* cross-origin sheet: cannot count, assume present */
      cssRules += 1000;
    }
  }
  if (cssRules < 100) issues.push({ check: "styles-missing", detail: `only ${cssRules} CSS rules loaded — utility CSS was not generated or not loaded` });
  for (const img of document.querySelectorAll("img")) {
    if (visible(img) && !img.hasAttribute("alt")) issues.push({ check: "img-alt", detail: img.src.slice(-60) });
  }
  return issues;
}

const browser = await chromium.launch();
const results = [];
try {
  for (const vp of allViewports) {
    for (const scheme of schemes) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 2,
        isMobile: vp.width < 600,
        hasTouch: vp.width < 600,
        locale: "ar-IQ",
        timezoneId: "Asia/Baghdad",
        colorScheme: scheme,
      });
      for (const pg of config.pages) {
        if (!viewportsFor(pg).includes(vp)) continue;
        const page = await context.newPage();
        const consoleErrors = [];
        page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text().slice(0, 200)));
        page.on("pageerror", (e) => consoleErrors.push(String(e).slice(0, 200)));
        const file = `${pg.name}--${vp.name}--${scheme}.png`;
        const entry = { page: pg.name, path: pg.path, viewport: vp.name, scheme, file, issues: [] };
        try {
          const resp = await page.goto(base + withQuery(pg.path), { waitUntil: "networkidle", timeout: 30000 });
          if (!resp || resp.status() >= 400) entry.issues.push({ check: "http", detail: `status ${resp ? resp.status() : "none"}` });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(300); // let transitions settle
          entry.issues.push(...(await page.evaluate(inspectPage, MIN_TARGET)));
          await page.screenshot({ path: path.join(outDir, file), fullPage: !viewportOnly, animations: "disabled" });
        } catch (e) {
          entry.issues.push({ check: "load", detail: String(e).slice(0, 200) });
        }
        for (const c of consoleErrors) entry.issues.push({ check: "console-error", detail: c });
        results.push(entry);
        await page.close();
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}

await fs.writeFile(path.join(outDir, "checks.json"), JSON.stringify(results, null, 2));

const failing = results.filter((r) => r.issues.length > 0);
const md = [
  "# UI screenshots",
  "",
  `Base: \`${base}\` · ${results.length} captures · ${failing.length} with automated issues`,
  "",
];
for (const r of results) {
  md.push(`## ${r.page} — ${r.viewport} / ${r.scheme}`, "", `\`${r.path}\``, "");
  if (r.issues.length) {
    md.push("**Automated issues:**", ...r.issues.map((i) => `- \`${i.check}\` ${i.detail}`), "");
  }
  md.push(`<img src="${r.file}" width="320" alt="${r.page}">`, "");
}
await fs.writeFile(path.join(outDir, "index.md"), md.join("\n"));

for (const r of results) {
  console.log(`${r.issues.length ? "FAIL" : "ok  "} ${r.file}${r.issues.length ? ` (${r.issues.length} issues)` : ""}`);
  for (const i of r.issues) console.log(`       ${i.check}: ${i.detail}`);
}
process.exit(failing.length ? 1 : 0);
