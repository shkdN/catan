#!/usr/bin/env node
// One-off contrast auditor for apps/client/src/styles.css.
// Extracts every `color:` declaration, resolves CSS custom properties,
// guesses the most likely background by inspecting the rule itself,
// nearby rules, and parent-selector chains, then computes WCAG contrast.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve as resolvePath } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const cssPath = resolvePath(here, "..", "apps", "client", "src", "styles.css");
const src = readFileSync(cssPath, "utf8");

// ---------- WCAG helpers ----------
function srgbToLinear(c) {
  c /= 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function relLuminance({ r, g, b }) {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}
function contrast(a, b) {
  const la = relLuminance(a);
  const lb = relLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

// ---------- Color parsing ----------
function parseHex(h) {
  h = h.trim().replace(/^#/, "");
  if (h.length === 3) {
    return {
      r: parseInt(h[0] + h[0], 16),
      g: parseInt(h[1] + h[1], 16),
      b: parseInt(h[2] + h[2], 16),
      a: 1,
    };
  }
  if (h.length === 4) {
    return {
      r: parseInt(h[0] + h[0], 16),
      g: parseInt(h[1] + h[1], 16),
      b: parseInt(h[2] + h[2], 16),
      a: parseInt(h[3] + h[3], 16) / 255,
    };
  }
  if (h.length === 6) {
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: 1,
    };
  }
  if (h.length === 8) {
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: parseInt(h.slice(6, 8), 16) / 255,
    };
  }
  return null;
}
function parseRgb(str) {
  const m = str.match(/rgba?\(\s*([0-9.]+)[ ,]+([0-9.]+)[ ,]+([0-9.]+)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)/i);
  if (!m) return null;
  let a = 1;
  if (m[4] != null) {
    a = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  }
  return { r: parseFloat(m[1]), g: parseFloat(m[2]), b: parseFloat(m[3]), a };
}
const NAMED = {
  white: "#ffffff",
  black: "#000000",
  transparent: "#00000000",
  red: "#ff0000",
  blue: "#0000ff",
  green: "#008000",
  yellow: "#ffff00",
  inherit: null,
  currentcolor: null,
  unset: null,
  initial: null,
  none: null,
};
function toRGB(value, tokens) {
  if (!value) return null;
  value = value.trim().toLowerCase();
  if (NAMED.hasOwnProperty(value)) {
    const h = NAMED[value];
    return h ? parseHex(h) : null;
  }
  if (value.startsWith("#")) return parseHex(value);
  if (value.startsWith("rgb")) return parseRgb(value);
  if (value.startsWith("var(")) {
    const inner = value.slice(4, -1);
    const parts = inner.split(",").map((s) => s.trim());
    const tokenName = parts[0];
    const fallback = parts.slice(1).join(",").trim();
    const resolved = tokens.get(tokenName);
    if (resolved) return toRGB(resolved, tokens);
    if (fallback) return toRGB(fallback, tokens);
    return null;
  }
  return null;
}

// Composite a foreground color (possibly with alpha) over a background.
function composite(fg, bg) {
  if (!fg || !bg) return fg;
  const a = fg.a ?? 1;
  if (a >= 1) return { ...fg, a: 1 };
  return {
    r: a * fg.r + (1 - a) * bg.r,
    g: a * fg.g + (1 - a) * bg.g,
    b: a * fg.b + (1 - a) * bg.b,
    a: 1,
  };
}

// ---------- Token extraction ----------
// Build per-theme token tables: rootTokens (light), darkTokens (overrides).
function extractTokens(src) {
  const lightTokens = new Map();
  const darkTokens = new Map();

  const rootBlock = src.match(/:root\s*\{([\s\S]*?)\}/);
  if (rootBlock) {
    for (const m of rootBlock[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      lightTokens.set(m[1], m[2].trim());
    }
  }
  const darkBlock = src.match(/\[data-theme="dark"\]\s*\{([\s\S]*?)\n\}/);
  if (darkBlock) {
    for (const m of darkBlock[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      darkTokens.set(m[1], m[2].trim());
    }
  }
  return { lightTokens, darkTokens };
}

// ---------- Rule extraction ----------
// Walk the CSS file rule by rule, tracking line numbers. Skip @-rules' interiors
// for keyframes/font-face/media (we still treat their selectors flatly enough).
function extractRules(src) {
  const rules = [];
  const lines = src.split("\n");
  // Simple parser: find selector { decls } blocks, ignoring nested at-rules.
  let i = 0;
  let lineNo = 1;
  let depth = 0;
  let inAtRule = null;
  while (i < src.length) {
    // Find next `{`
    const open = src.indexOf("{", i);
    if (open === -1) break;
    const selector = src.slice(i, open).trim();
    const selStartLine = lineCount(src, 0, i - 1) + 1;
    const selLine = lineCount(src, 0, open);
    // Find matching `}`
    let j = open + 1;
    let d = 1;
    while (j < src.length && d > 0) {
      const c = src[j];
      if (c === "{") d++;
      else if (c === "}") d--;
      j++;
    }
    const body = src.slice(open + 1, j - 1);
    // If selector is an at-rule like @media, @supports — recurse into body to find inner rules.
    if (selector.startsWith("@")) {
      if (selector.startsWith("@keyframes") || selector.startsWith("@font-face") || selector.startsWith("@property")) {
        // skip body
      } else {
        const innerOffset = open + 1;
        const inner = extractRulesFromRange(src, innerOffset, j - 1, selector);
        rules.push(...inner);
      }
    } else {
      // Get the start line of the rule body for line-number reporting.
      const blockStartLine = lineCount(src, 0, open) + 1;
      rules.push({
        selector,
        body,
        selLine: selStartLine,
        bodyStartLine: blockStartLine,
        atRule: null,
      });
    }
    i = j;
  }
  return rules;
}
function extractRulesFromRange(src, start, end, atRule) {
  const subSrc = src.slice(start, end);
  const baseLine = lineCount(src, 0, start);
  const rules = [];
  let i = 0;
  while (i < subSrc.length) {
    const open = subSrc.indexOf("{", i);
    if (open === -1) break;
    const selector = subSrc.slice(i, open).trim();
    if (selector.startsWith("@")) {
      // Skip nested at-rule
      let j = open + 1;
      let d = 1;
      while (j < subSrc.length && d > 0) {
        const c = subSrc[j];
        if (c === "{") d++;
        else if (c === "}") d--;
        j++;
      }
      i = j;
      continue;
    }
    let j = open + 1;
    let d = 1;
    while (j < subSrc.length && d > 0) {
      const c = subSrc[j];
      if (c === "{") d++;
      else if (c === "}") d--;
      j++;
    }
    const body = subSrc.slice(open + 1, j - 1);
    rules.push({
      selector,
      body,
      selLine: baseLine + lineCount(subSrc, 0, i) + 1,
      bodyStartLine: baseLine + lineCount(subSrc, 0, open) + 1,
      atRule,
    });
    i = j;
  }
  return rules;
}
function lineCount(src, from, to) {
  let n = 0;
  for (let i = from; i <= to && i < src.length; i++) if (src[i] === "\n") n++;
  return n;
}

// Extract declarations from a rule body.
function extractDecls(body) {
  const decls = [];
  for (const m of body.matchAll(/([\w-]+)\s*:\s*([^;]+?)\s*(?:!important)?\s*;/g)) {
    decls.push({ prop: m[1].trim().toLowerCase(), value: m[2].trim() });
  }
  return decls;
}

// ---------- Selector / background inference ----------
// Given a flat list of rules, build:
//   colorRules: every rule that sets a text color
//   bgRules:    every rule that sets background-color or background (parsed to a color if possible)
// For each color rule, find the most likely effective background:
//   1. Same selector also sets a background → use it.
//   2. Strip terminal pseudo-classes/state modifiers (e.g. `:hover`, `.is-locked`) and look up that selector.
//   3. Walk left through the descendant-combinator selector to find ancestor selectors that have a background.
//   4. Fall back to theme default (parchment for light, panel for dark).
function buildIndex(rules) {
  const bgBySelector = new Map();
  const colorBySelector = new Map();
  for (const r of rules) {
    const decls = extractDecls(r.body);
    let bg = null;
    let color = null;
    for (const d of decls) {
      if (d.prop === "background-color" || d.prop === "background") {
        bg = d.value;
      } else if (d.prop === "color") {
        color = d.value;
      }
    }
    if (bg) bgBySelector.set(r.selector, { value: bg, rule: r });
    if (color) {
      if (!colorBySelector.has(r.selector)) colorBySelector.set(r.selector, []);
      colorBySelector.get(r.selector).push({ value: color, rule: r, decls });
    }
  }
  return { bgBySelector, colorBySelector };
}

function isDarkSelector(sel) {
  return /\[data-theme="dark"\]/.test(sel);
}

// Try to extract a usable background color string from a `background:` shorthand.
// Background shorthand can be: "var(--foo)", "#abc", "linear-gradient(...)", "rgba(...) url(...)" etc.
function extractBgColor(value) {
  // If it's a function gradient, pull the first non-transparent color stop.
  if (/^(linear|radial|conic)-gradient\(/i.test(value)) {
    const inside = value.slice(value.indexOf("(") + 1, value.lastIndexOf(")"));
    // Strip angle/position prefix(es), then split top-level commas.
    const stops = splitTopLevel(inside, ",")
      .slice()
      .map((s) => s.trim())
      .filter((s) => !/^to\b/i.test(s) && !/^(deg|turn|rad|grad|\d|\.|-)/.test(s) || isColorish(s));
    // Pick the first stop that looks like a color (not pure number/angle).
    for (const stop of stops) {
      const colorPart = stop.split(/\s+/).find((tok) => isColorish(tok));
      if (colorPart) return colorPart;
    }
    return null;
  }
  // Else if it's a list of layers (e.g. "var(--c), url(...), #abc"), pick the first color-ish token.
  const parts = splitTopLevel(value, ",");
  for (const part of parts) {
    const trimmed = part.trim();
    if (isColorish(trimmed)) return trimmed;
    // Take first colorish token from the part
    const tok = splitTopLevel(trimmed, " ").find((t) => isColorish(t.trim()));
    if (tok) return tok.trim();
  }
  // Layered background shorthand often ends with the background-color last.
  return value.trim();
}
function isColorish(tok) {
  if (!tok) return false;
  tok = tok.trim();
  return (
    tok.startsWith("#") ||
    tok.startsWith("rgb") ||
    tok.startsWith("hsl") ||
    tok.startsWith("var(--") ||
    NAMED.hasOwnProperty(tok.toLowerCase())
  );
}
function splitTopLevel(str, sep) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    if (depth === 0 && c === sep) {
      out.push(cur);
      cur = "";
    } else {
      cur += c;
    }
  }
  if (cur) out.push(cur);
  return out;
}

// Strip a trailing pseudo-class/element (`:hover`, `:focus-visible`, `::before`) from a selector chain.
function stripPseudo(sel) {
  return sel.replace(/(::?[\w-]+(\([^)]*\))?)+\s*$/, "").trim();
}
// Get the "rightmost" simple selector (e.g. `.foo` from `.bar .foo:hover`).
function rightmostSimple(sel) {
  const cleaned = stripPseudo(sel);
  const parts = cleaned.split(/[\s>+~]+/);
  return parts[parts.length - 1] || cleaned;
}
// Get the dominant class from a simple selector (e.g. ".foo.bar" → ".foo").
function dominantClass(sel) {
  const m = sel.match(/^\.[\w-]+/);
  return m ? m[0] : sel;
}

// Heuristic surface mappings — match by substring on the selector,
// returns the value to feed through resolveBg(). Earlier entries win.
const SURFACE_HINTS = [
  // Cinematic dark backdrop (menu + game shells, hero, theme toggle pill)
  [/\b(menu-hero|cinematic-backdrop|theme-toggle|app-body-cinematic)\b/, "var(--sea-deep)"],
  [/\bhero(-|$|\s)/, "linear-gradient(#164a66, #0c2a3a)"],
  // Wood phase banner (top of in-game shell)
  [/\bphase-(banner|label|wait-hint|turn-who|active-line|active-name|active-label|chip|chip--muted|clean-text|room-label|spectator-chip|spectator-count|match-label|match-time|host-control|detail|connection-pip)\b/, "var(--wood-dark)"],
  // Public room cards — overlay on dark backdrop
  [/\bpublic-room-card/, "var(--sea-deep)"],
  // Stone surfaces
  [/\bsurface-stone\b|\bdice-display\b|\bdice-tray\b|\bdie-/, "var(--stone)"],
  // Board / SVG
  [/\bboard-/, "var(--sea-deep)"],
  // Bottom-bar timer container has its own parchment-tinted strip
  [/\bbottom-bar-turn-timer\b/, "rgba(232, 217, 184, 0.6)"],
  // Dev-cheat dark red panel
  [/\bdev-cheat-/, "#150909"],
  // Card-fly is a transient floating animation — judge against parchment by default
  [/\bcard-fly-/, "var(--parchment)"],
  // Event log lines paint their own background — skip via own-bg logic
];
function hintedSurface(selector) {
  for (const [re, val] of SURFACE_HINTS) if (re.test(selector)) return val;
  return null;
}

// ---------- Background lookup ----------
function lookupBg(selector, bgBySelector, theme) {
  const hint = hintedSurface(selector);
  if (hint) return { value: hint, source: "hint", from: hint };
  // 1. Exact selector
  if (bgBySelector.has(selector)) {
    return { value: bgBySelector.get(selector).value, source: "exact", from: selector };
  }
  // 2. Strip pseudo and re-try
  const stripped = stripPseudo(selector);
  if (stripped !== selector && bgBySelector.has(stripped)) {
    return { value: bgBySelector.get(stripped).value, source: "strippedPseudo", from: stripped };
  }
  // 3. Rightmost class only (drops dark-theme prefix, ancestor selectors)
  const rm = rightmostSimple(selector);
  const dom = dominantClass(rm);
  if (bgBySelector.has(dom)) {
    return { value: bgBySelector.get(dom).value, source: "rightmostClass", from: dom };
  }
  // 4. Theme-prefixed dominant class (`[data-theme="dark"] .foo`)
  if (theme === "dark") {
    const candidate = `[data-theme="dark"] ${dom}`;
    if (bgBySelector.has(candidate)) {
      return { value: bgBySelector.get(candidate).value, source: "themedRightmost", from: candidate };
    }
  }
  // 5. Walk left through ancestor combinators looking for a background.
  const parts = selector.split(/[\s>+~]+/).filter(Boolean);
  for (let i = parts.length - 2; i >= 0; i--) {
    const ancestor = parts[i];
    const acls = dominantClass(stripPseudo(ancestor));
    if (bgBySelector.has(acls)) {
      return { value: bgBySelector.get(acls).value, source: "ancestor", from: acls };
    }
  }
  // 6. Default by theme
  return {
    value: theme === "dark" ? "var(--panel)" : "var(--parchment)",
    source: "default",
    from: theme === "dark" ? "var(--panel)" : "var(--parchment)",
  };
}

// ---------- Main ----------
const { lightTokens, darkTokens } = extractTokens(src);
const rules = extractRules(src);
const { bgBySelector, colorBySelector } = buildIndex(rules);

// Two passes: light theme and dark theme.
// Light: only consider rules that DON'T start with `[data-theme="dark"]`.
// Dark: consider rules that DO, plus also resolve tokens via dark token table.
const tokensFor = (theme) => {
  const t = new Map(lightTokens);
  if (theme === "dark") for (const [k, v] of darkTokens) t.set(k, v);
  return t;
};

function resolveColor(value, tokens, bgRGB = null) {
  let rgb = toRGB(value, tokens);
  if (!rgb) return null;
  // If the foreground has alpha, composite over bg.
  if (rgb.a < 1 && bgRGB) rgb = composite(rgb, bgRGB);
  return rgb;
}
function resolveBg(value, tokens, fallback = null) {
  const raw = extractBgColor(value);
  if (!raw) return fallback;
  const rgb = toRGB(raw, tokens);
  if (!rgb) return fallback;
  if (rgb.a < 1 && fallback) return composite(rgb, fallback);
  return rgb;
}

const themeDefaults = {
  light: parseHex("#f3e4c4"),
  dark: parseHex("#151a1b"),
};

function audit(theme) {
  const tokens = tokensFor(theme);
  const issues = [];
  for (const rule of rules) {
    // Skip CSS comments accidentally captured as selectors
    if (rule.selector.startsWith("/*") || rule.selector.includes("*/")) continue;
    // Skip dev-only and animation/keyframe noise
    if (/\bdev-cheat-/.test(rule.selector)) continue;
    if (/\bcard-fly-/.test(rule.selector)) continue; // transient animation, not steady-state
    const inDarkBlock = isDarkSelector(rule.selector);
    if (theme === "light" && inDarkBlock) continue;
    if (theme === "dark") {
      if (!inDarkBlock) {
        // Skip base rules in dark pass — most are on themed surfaces that don't change,
        // and we don't want to double-count. The dark-pass should focus on dark-only overrides.
        continue;
      }
    }
    const decls = extractDecls(rule.body);
    const colorDecl = decls.find((d) => d.prop === "color");
    if (!colorDecl) continue;
    // Background:
    let bg;
    const ownBg = decls.find((d) => d.prop === "background-color" || d.prop === "background");
    if (ownBg) {
      bg = resolveBg(ownBg.value, tokens, themeDefaults[theme]);
    } else {
      const lookup = lookupBg(rule.selector, bgBySelector, theme);
      bg = resolveBg(lookup.value, tokens, themeDefaults[theme]);
    }
    if (!bg) bg = themeDefaults[theme];

    // Apply element opacity if present (composite text onto bg by reducing alpha by opacity).
    const opacityDecl = decls.find((d) => d.prop === "opacity");
    let opacity = 1;
    if (opacityDecl) {
      const v = parseFloat(opacityDecl.value);
      if (!isNaN(v)) opacity = v;
    }
    let fg = resolveColor(colorDecl.value, tokens, bg);
    if (!fg) continue;
    if (opacity < 1) {
      const effAlpha = (fg.a ?? 1) * opacity;
      fg = composite({ ...fg, a: effAlpha }, bg);
    }
    const ratio = contrast(fg, bg);

    // Determine "large text" threshold per WCAG: 18pt (~24px) regular or 14pt bold (~18.66px).
    const fsDecl = decls.find((d) => d.prop === "font-size");
    const fwDecl = decls.find((d) => d.prop === "font-weight");
    const px = fsDecl ? estimatePx(fsDecl.value) : null;
    const isBold = fwDecl ? parseInt(fwDecl.value, 10) >= 600 || /\bbold\b/i.test(fwDecl.value) : false;
    const isLarge = px != null && (px >= 24 || (isBold && px >= 18.5));
    const required = isLarge ? 3.0 : 4.5;
    const target = isLarge ? 4.5 : 6.0; // our internal "with headroom" goal

    const severity =
      ratio < required ? "FAIL" : ratio < target ? "WEAK" : "OK";

    if (severity === "OK") continue;

    issues.push({
      theme,
      severity,
      ratio: ratio.toFixed(2),
      required,
      target,
      line: rule.bodyStartLine,
      selector: rule.selector,
      fgRaw: colorDecl.value,
      bgRaw: ownBg ? ownBg.value : lookupBg(rule.selector, bgBySelector, theme).value,
      fgHex: rgbToHex(fg),
      bgHex: rgbToHex(bg),
      opacity,
      px,
      isBold,
      isLarge,
    });
  }
  return issues;
}

function rgbToHex({ r, g, b }) {
  const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return "#" + h(r) + h(g) + h(b);
}
function estimatePx(v) {
  v = v.trim();
  const numMatch = v.match(/^(-?\d*\.?\d+)\s*([a-z%]+)?/i);
  if (!numMatch) return null;
  const n = parseFloat(numMatch[1]);
  const unit = (numMatch[2] || "").toLowerCase();
  if (unit === "px") return n;
  if (unit === "rem" || unit === "em") return n * 16;
  if (unit === "pt") return n * 1.333;
  if (unit === "%") return null;
  if (v.startsWith("clamp(")) {
    // crude: pull preferred (middle) value
    const inner = v.slice(6, -1);
    const parts = splitTopLevel(inner, ",");
    if (parts.length === 3) {
      return estimatePx(parts[1].trim());
    }
  }
  return null;
}

const lightIssues = audit("light");
const darkIssues = audit("dark");

function print(theme, issues) {
  issues.sort((a, b) => parseFloat(a.ratio) - parseFloat(b.ratio));
  console.log(`\n========== ${theme.toUpperCase()} THEME — ${issues.length} issue(s) ==========\n`);
  for (const i of issues) {
    const size = i.px ? `${i.px.toFixed(1)}px${i.isBold ? " bold" : ""}${i.isLarge ? " [LARGE]" : ""}` : "";
    console.log(
      `${i.severity}  ${i.ratio.padStart(5)}:1  needs ${i.required}:1  L${i.line}  ${size}`
    );
    console.log(`     selector: ${i.selector}`);
    console.log(`     fg: ${i.fgRaw} → ${i.fgHex}${i.opacity < 1 ? `  opacity:${i.opacity}` : ""}`);
    console.log(`     bg: ${i.bgRaw} → ${i.bgHex}`);
    console.log();
  }
}
print("light", lightIssues);
print("dark", darkIssues);
console.log(
  `\nTotal: ${lightIssues.length + darkIssues.length} (${
    lightIssues.filter((i) => i.severity === "FAIL").length +
    darkIssues.filter((i) => i.severity === "FAIL").length
  } FAIL / ${
    lightIssues.filter((i) => i.severity === "WEAK").length +
    darkIssues.filter((i) => i.severity === "WEAK").length
  } WEAK)`
);
