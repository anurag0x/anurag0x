// Draws every profile card as an animated SVG (light + dark) into profile/cards/ and writes README.md.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import sharp from "sharp";
import subsetFont from "subset-font";
import * as icons from "simple-icons";

const require = createRequire(import.meta.url);
const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, "..");
const cardsDir = path.join(dir, "cards");
const config = JSON.parse(await readFile(path.join(dir, "config.json"), "utf8"));
await mkdir(cardsDir, { recursive: true });

// ---------------------------------------------------------------- theme
const THEMES = {
  light: { card: "#FBF3EC", border: "#EAD3CC", text: "#1E0B0C", mute: "#7A5E5A",
           sq: ["#F1E2DD", "#F7C6BF", "#F08A80", "#E1141A", "#9A0B10"] },
  dark:  { card: "#140A0B", border: "#2E1A1C", text: "#FBF3EC", mute: "#A98F8B",
           sq: ["#24100F", "#5A0D12", "#9A1218", "#E1141A", "#FF5A5E"] },
};
const ACCENT = "#E1141A";
const FULL = 1280, HALF = 630, CYCLE = 12; // seconds per build-hold-clear loop

// ---------------------------------------------------------------- data
const dataFile = path.join(dir, "data", "github.json");
const real = existsSync(dataFile);
const data = real ? JSON.parse(await readFile(dataFile, "utf8")) : sampleData();

function rng(seed) { // mulberry32
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function sampleData() {
  const r = rng(42), cal = [];
  const end = new Date(); end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end); start.setUTCDate(start.getUTCDate() - 364 - start.getUTCDay());
  for (let d = new Date(start), i = 0; d <= end; d.setUTCDate(d.getUTCDate() + 1), i++) {
    const busy = 0.35 + 0.5 * Math.sin(i / 40) ** 2;
    const count = r() < busy ? Math.floor(r() * 12) + 1 : 0;
    cal.push({ date: d.toISOString().slice(0, 10), count, level: count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : count < 9 ? 3 : 4 });
  }
  for (let k = 0; k < 41; k++) { const c = cal[cal.length - 120 + k]; if (!c.count) { c.count = 2; c.level = 1; } }
  return {
    totals: { contributions: cal.reduce((a, c) => a + c.count, 0), commits: 1240, prs: 86, issues: 31, stars: 54, repos: 46, followers: 7 },
    calendar: cal,
    languages: [{ name: "TypeScript", size: 46 }, { name: "JavaScript", size: 31 }, { name: "Python", size: 14 }, { name: "HTML", size: 5 }, { name: "CSS", size: 4 }],
  };
}

// ---------------------------------------------------------------- helpers
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const f = (n) => +n.toFixed(2);
const charW = 0.6; // JetBrains Mono advance per em
const textW = (s, size) => s.length * size * charW;
function wrap(s, max) {
  const out = []; let cur = "";
  for (const w of s.split(/\s+/)) { if (cur && (cur + " " + w).length > max) { out.push(cur); cur = w; } else cur = cur ? cur + " " + w : w; }
  if (cur) out.push(cur); return out;
}
function lum(hex) {
  const c = hex.replace("#", "").match(/../g).map((x) => { const v = parseInt(x, 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function mix(a, b, t) {
  const pa = a.slice(1).match(/../g).map((x) => parseInt(x, 16)), pb = b.slice(1).match(/../g).map((x) => parseInt(x, 16));
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
const fmt = (n) => n.toLocaleString("en-US");
const anim = (cls, delay, extra = "") => `class="${cls}" style="animation-delay:${f(delay)}s${extra}"`;

// 5x7 pixel font
const FONT = {
  A:["01110","10001","10001","11111","10001","10001","10001"], B:["11110","10001","10001","11110","10001","10001","11110"],
  C:["01111","10000","10000","10000","10000","10000","01111"], D:["11110","10001","10001","10001","10001","10001","11110"],
  E:["11111","10000","10000","11110","10000","10000","11111"], F:["11111","10000","10000","11110","10000","10000","10000"],
  G:["01111","10000","10000","10011","10001","10001","01111"], H:["10001","10001","10001","11111","10001","10001","10001"],
  I:["11111","00100","00100","00100","00100","00100","11111"], J:["00111","00010","00010","00010","00010","10010","01100"],
  K:["10001","10010","10100","11000","10100","10010","10001"], L:["10000","10000","10000","10000","10000","10000","11111"],
  M:["10001","11011","10101","10101","10001","10001","10001"], N:["10001","11001","10101","10011","10001","10001","10001"],
  O:["01110","10001","10001","10001","10001","10001","01110"], P:["11110","10001","10001","11110","10000","10000","10000"],
  Q:["01110","10001","10001","10001","10101","10010","01101"], R:["11110","10001","10001","11110","10100","10010","10001"],
  S:["01111","10000","10000","01110","00001","00001","11110"], T:["11111","00100","00100","00100","00100","00100","00100"],
  U:["10001","10001","10001","10001","10001","10001","01110"], V:["10001","10001","10001","10001","10001","01010","00100"],
  W:["10001","10001","10001","10101","10101","10101","01010"], X:["10001","10001","01010","00100","01010","10001","10001"],
  Y:["10001","10001","01010","00100","00100","00100","00100"], Z:["11111","00001","00010","00100","01000","10000","11111"],
  " ":["000","000","000","000","000","000","000"],
};
function pixelText(s) {
  const cells = []; let x = 0;
  for (const ch of s.toUpperCase()) { const g = FONT[ch] || FONT[" "];
    g.forEach((row, r) => [...row].forEach((v, c) => { if (v === "1") cells.push([x + c, r]); })); x += g[0].length + 1; }
  return { cells, width: Math.max(0, x - 1) };
}

// fonts (subset per card)
const fontFiles = {
  400: await readFile(require.resolve("@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2")),
  700: await readFile(require.resolve("@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2")),
};
async function fontCss(text) {
  const chars = [...new Set(text + "0123456789 ")].join("");
  let css = "";
  for (const w of [400, 700]) {
    const sub = await subsetFont(fontFiles[w], chars, { targetFormat: "woff2" });
    css += `@font-face{font-family:JBM;font-weight:${w};src:url(data:font/woff2;base64,${sub.toString("base64")}) format("woff2")}`;
  }
  return css;
}

// icons
function iconSvg(slug, x, y, size, t) {
  const key = "si" + slug.charAt(0).toUpperCase() + slug.slice(1);
  const ic = icons[key];
  if (ic) {
    let color = "#" + ic.hex;
    const bg = lum(t.card), fg = lum(color);
    if (Math.abs(bg - fg) < 0.12 || (bg < 0.1 && fg < 0.06)) color = t.text;
    else if (bg > 0.5 && fg > 0.55) color = mix(color, "#000000", 0.28);
    return `<svg x="${f(x)}" y="${f(y)}" width="${size}" height="${size}" viewBox="0 0 24 24"><path fill="${color}" d="${ic.path}"/></svg>`;
  }
  return lineIcon(slug, x, y, size, t);
}
function lineIcon(slug, x, y, s, t) {
  const st = `fill="none" stroke="${t.text}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"`;
  const g = (inner) => `<svg x="${f(x)}" y="${f(y)}" width="${s}" height="${s}" viewBox="0 0 24 24">${inner}</svg>`;
  if (slug === "globe") return g(`<circle cx="12" cy="12" r="9" ${st}/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" ${st}/>`);
  if (slug === "linkedin") return g(`<rect x="3" y="3" width="18" height="18" rx="3" ${st}/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7" ${st}/>`);
  if (slug === "email" || slug === "gmail") return g(`<rect x="3" y="5" width="18" height="14" rx="2" ${st}/><path d="M3 7l9 6 9-6" ${st}/>`);
  if (slug === "langfuse") return g(`<path d="M4 18c4 0 4-12 8-12s4 12 8 12" ${st}/><circle cx="4" cy="18" r="1.6" fill="${t.text}"/><circle cx="12" cy="6" r="1.6" fill="${t.text}"/><circle cx="20" cy="18" r="1.6" fill="${t.text}"/>`);
  return g(`<rect x="4" y="4" width="16" height="16" rx="3" ${st}/><path d="M9 12h6M12 9v6" ${st}/>`);
}

// ---------------------------------------------------------------- card shell
function baseCss(t) {
  const T = CYCLE;
  return `
text{font-family:JBM,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;fill:${t.text}}
.m{fill:${t.mute}} .acc{fill:${ACCENT}} .b{font-weight:700}
.p,.f,.d,.fl,.r,.dash,.ov,.sw{transform-box:fill-box;transform-origin:center;animation-duration:${T}s;animation-iteration-count:infinite;animation-fill-mode:both;animation-timing-function:ease-out}
.p{animation-name:pop} .f{animation-name:fade} .d{animation-name:drop} .fl{animation-name:flip} .r{animation-name:rise}
.dash{animation-name:dash;animation-timing-function:linear}
.ov{opacity:0;animation-name:ov} .sw{opacity:0;animation-name:sweep;animation-timing-function:linear;transform-box:view-box}
@keyframes pop{0%{opacity:0;transform:scale(.2)}3%{opacity:1;transform:scale(1.18)}5%{transform:scale(1)}84%{opacity:1;transform:scale(1)}90%,100%{opacity:0;transform:scale(.2)}}
@keyframes fade{0%{opacity:0}5%{opacity:1}84%{opacity:1}90%,100%{opacity:0}}
@keyframes rise{0%{opacity:0;transform:translateY(8px)}5%{opacity:1;transform:translateY(0)}84%{opacity:1;transform:translateY(0)}90%,100%{opacity:0;transform:translateY(0)}}
@keyframes drop{0%{opacity:0;transform:translateY(-46px)}4%{opacity:1;transform:translateY(2px)}5.5%{transform:translateY(0)}84%{opacity:1;transform:translateY(0)}90%,100%{opacity:0;transform:translateY(0)}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}5%{opacity:1;transform:scaleX(1)}84%{opacity:1;transform:scaleX(1)}90%,100%{opacity:0;transform:scaleX(0)}}
@keyframes dash{0%{stroke-dashoffset:var(--L)}22%{stroke-dashoffset:0}84%{stroke-dashoffset:0;opacity:1}90%,100%{opacity:0;stroke-dashoffset:0}}
@keyframes ov{0%{opacity:0}2%{opacity:1}18%{opacity:1}24%,100%{opacity:0}}
@keyframes sweep{0%{opacity:0;transform:translateX(0)}1%{opacity:.85}11%{opacity:.85;transform:translateX(var(--W))}12%,100%{opacity:0;transform:translateX(var(--W))}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.ov,.sw{opacity:0!important}}`;
}

async function card({ name, mode, w, h, body, label, sample }) {
  const t = THEMES[mode];
  for (let k = 0; k < 3; k++) body = body.replace(/class="([^"]*)"([^<>]*?) class="([^"]*)"/g, 'class="$1 $3"$2');
  const textContent = body.replace(/<style[\s\S]*?<\/style>/g, "").match(/>([^<]+)</g)?.map((s) => s.slice(1, -1)).join("") || "";
  let extra = "";
  if (sample) {
    const sw = textW("Sample data", 12) + 20;
    extra = `<g><rect x="${w - sw - 18}" y="18" width="${sw}" height="24" rx="12" fill="none" stroke="${t.border}"/><text x="${w - 18 - sw / 2}" y="34.5" class="m" font-size="12" text-anchor="middle">Sample data</text></g>`;
  }
  const decoded = (textContent + (sample ? "Sample data" : "")).replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title><style>${await fontCss(decoded)}${baseCss(t)}</style><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="16" fill="${t.card}" stroke="${t.border}" stroke-width="2"/>${body}${extra}</svg>`;
  await writeFile(path.join(cardsDir, `${name}-${mode}.svg`), svg);
}

function heading(t, title, cmd, x = 40, y = 52, d = 0) {
  return `<rect x="${x}" y="${y - 15}" width="14" height="14" rx="2" fill="${ACCENT}" ${anim("p", d)}/>` +
    `<text x="${x + 26}" y="${y}" font-size="22" class="b" ${anim("f", d + 0.1)}>${esc(title)}</text>` +
    (cmd ? `<text x="${x + 26 + textW(title, 22) + 16}" y="${y}" font-size="17" class="m" ${anim("f", d + 0.25)}>${esc(cmd)}</text>` : "");
}

// ---------------------------------------------------------------- 1. header
async function photoGrid() {
  const N = 40;
  const meta = await sharp(path.join(dir, config.photo.file)).metadata();
  const c = config.photo.crop || { left: 0, top: 0, size: 1 };
  const side = Math.min(meta.width, meta.height);
  const region = { left: Math.round(c.left * side), top: Math.round(c.top * side), width: Math.round(c.size * side), height: Math.round(c.size * side) };
  const { data: px } = await sharp(path.join(dir, config.photo.file)).extract(region).resize(N, N, { fit: "cover" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const L = [], rgb = [];
  for (let i = 0; i < N * N; i++) { const r = px[i * 3], g = px[i * 3 + 1], b = px[i * 3 + 2]; rgb.push([r, g, b]); L.push(0.299 * r + 0.587 * g + 0.114 * b); }
  // background: flood fill from the edges over light, low-saturation pixels that change smoothly
  const bg = new Array(N * N).fill(false), stack = [];
  const isBgLike = (i) => { const [r, g, b] = rgb[i]; return L[i] > 105 && Math.max(r, g, b) - Math.min(r, g, b) < 40; };
  for (let k = 0; k < N; k++) for (const i of [k, (N - 1) * N + k, k * N, k * N + N - 1]) if (isBgLike(i) && !bg[i]) { bg[i] = true; stack.push(i); }
  while (stack.length) {
    const i = stack.pop(), x = i % N, y = (i / N) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = ny * N + nx; if (bg[j] || !isBgLike(j) || Math.abs(L[j] - L[i]) > 16) continue;
      bg[j] = true; stack.push(j);
    }
  }
  // 7 shades by rank among face pixels (equalised so the face always has contrast)
  const face = L.map((v, i) => [v, i]).filter(([, i]) => !bg[i]).sort((a, b) => a[0] - b[0]);
  const shade = new Array(N * N).fill(-1);
  face.forEach(([, i], k) => { shade[i] = Math.min(6, Math.floor((k / face.length) * 7)); });
  return { N, shade };
}

async function header() {
  const { N, shade } = await photoGrid();
  const name = config.name.toUpperCase().slice(0, 8);
  const { cells, width } = pixelText(name);
  for (const mode of ["light", "dark"]) {
    const t = THEMES[mode]; const r = rng(7);
    const ramp = [0, 1, 2, 3, 4, 5, 6].map((k) => { const pos = 1 + (k / 6) * 3, a = Math.floor(pos), b = Math.min(4, a + 1); return mix(t.sq[a], t.sq[b], pos - a); });
    let b = "";
    // photo
    const P = 9, S = 7.4, px0 = 40, py0 = 30;
    for (let i = 0; i < N * N; i++) {
      const x = i % N, y = (i / N) | 0;
      const s = shade[i];
      const col = s < 0 ? t.sq[0] : ramp[mode === "dark" ? s : 6 - s];
      b += `<rect x="${px0 + x * P}" y="${py0 + y * P}" width="${S}" height="${S}" rx="1.6" fill="${col}" ${anim("p", 0.15 + (x + y) * 0.028)}/>`;
    }
    // name grid
    const cols = width + 4, rows = 11, gx0 = 440, gW = FULL - gx0 - 40;
    const G = Math.min(22, gW / cols), GS = f(G * 0.82);
    const gy0 = 34, on = new Set(cells.map(([c, rr]) => `${c + 2},${rr + 2}`));
    const nameRects = [];
    for (let c = 0; c < cols; c++) for (let rr = 0; rr < rows; rr++) {
      const x = f(gx0 + c * G), y = f(gy0 + rr * G);
      b += `<rect x="${x}" y="${y}" width="${GS}" height="${GS}" rx="3" fill="${t.sq[0]}" ${anim("p", 0.1 + c * 0.018 + rr * 0.01)}/>`;
      if (on.has(`${c},${rr}`)) {
        const col = r() < 0.65 ? t.sq[3] : t.sq[4];
        b += `<rect x="${x}" y="${y}" width="${GS}" height="${GS}" rx="3" fill="${col}" ${anim("p", 2.5 + c * 0.045 + rr * 0.008)}/>`;
        nameRects.push(`<rect x="${x}" y="${y}" width="${GS}" height="${GS}" rx="3"/>`);
      } else {
        const v = r(), lvl = v < 0.5 ? 0 : v < 0.72 ? 1 : v < 0.87 ? 2 : v < 0.96 ? 3 : 4;
        if (lvl) b += `<rect x="${x}" y="${y}" width="${GS}" height="${GS}" rx="3" fill="${t.sq[lvl]}" ${anim("ov", 0.3 + c * 0.018 + rr * 0.01)}/>`;
      }
    }
    // soft light sweep across the name
    const nx0 = gx0 + 2 * G - 140, sweepW = width * G + 280;
    b += `<defs><clipPath id="nm">${nameRects.join("")}</clipPath><linearGradient id="lg" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>`;
    b += `<g clip-path="url(#nm)"><rect x="${f(nx0)}" y="${gy0}" width="120" height="${f(rows * G)}" fill="url(#lg)" ${anim("sw", 4.1, `;--W:${f(sweepW)}px`)}/></g>`;
    // role + location
    const ty = gy0 + rows * G + 46;
    const rs = Math.max(16, Math.min(21, gW / (config.role.length * charW)));
    const roleLines = wrap(config.role, Math.floor(gW / (rs * charW)));
    roleLines.forEach((ln, k) => { b += `<text x="${gx0}" y="${f(ty + k * 30)}" font-size="${f(rs)}" class="b" ${anim("r", 3.4 + k * 0.15)}>${esc(ln)}</text>`; });
    const ly = ty + roleLines.length * 30 + 10;
    b += `<rect x="${gx0}" y="${f(ly - 11)}" width="11" height="11" rx="2" fill="${ACCENT}" ${anim("p", 3.8)}/>`;
    b += `<text x="${gx0 + 20}" y="${f(ly)}" font-size="16" class="m" ${anim("r", 3.85)}>${esc(config.location)}  ·  @${esc(config.username)}</text>`;
    await card({ name: "header", mode, w: FULL, h: 420, body: b, label: `${config.name}: ${config.role}, ${config.location}` });
  }
}

// ---------------------------------------------------------------- 2. about (git log --graph)
async function about() {
  const items = config.about;
  const step = 46, y0 = 112, h = y0 + (items.length - 1) * step + 56;
  for (const mode of ["light", "dark"]) {
    const t = THEMES[mode];
    let b = heading(t, "about", "git log --graph");
    const lx = 54, L = (items.length - 1) * step;
    b += `<line x1="${lx}" y1="${y0}" x2="${lx}" y2="${y0 + L}" stroke="${ACCENT}" stroke-width="3" stroke-dasharray="${L}" class="dash" style="--L:${L};animation-delay:.5s"/>`;
    items.forEach((it, i) => {
      const y = y0 + i * step, d = 0.5 + i * 0.32;
      const hash = createHash("sha1").update(it.message).digest("hex").slice(0, 7);
      b += i === 0
        ? `<rect x="${lx - 8}" y="${y - 8}" width="16" height="16" rx="3" fill="${t.card}" stroke="${ACCENT}" stroke-width="3" ${anim("p", d)}/>`
        : `<rect x="${lx - 7}" y="${y - 7}" width="14" height="14" rx="2.5" fill="${ACCENT}" ${anim("p", d)}/>`;
      let x = 86;
      let line = `<tspan class="m">${hash}</tspan>`;
      if (i === 0) line += `  <tspan class="acc b">(HEAD -&gt; main)</tspan>`;
      line += `  <tspan class="b">${esc(it.message)}</tspan>`;
      b += `<text x="${x}" y="${y + 6}" font-size="17" ${anim("r", d + 0.08)}>${line}</text>`;
      b += `<text x="${FULL - 40}" y="${y + 6}" font-size="14" class="m" text-anchor="end" ${anim("f", d + 0.2)}>${esc(it.date)}</text>`;
    });
    await card({ name: "about", mode, w: FULL, h, body: b, label: "About: " + items.map((i) => i.message).join("; ") });
  }
}

// ---------------------------------------------------------------- 3. stack
async function stack() {
  const tools = config.stack.slice(0, 16), perRow = 8, gap = 16;
  const tw = (FULL - 80 - gap * (perRow - 1)) / perRow, th = 118;
  const rows = Math.ceil(tools.length / perRow), h = 96 + rows * (th + gap) + 24;
  for (const mode of ["light", "dark"]) {
    const t = THEMES[mode];
    let b = heading(t, "stack", `ls ~/stack | wc -l   ${tools.length}`);
    tools.forEach((tool, i) => {
      const x = 40 + (i % perRow) * (tw + gap), y = 96 + Math.floor(i / perRow) * (th + gap), d = 0.4 + i * 0.13;
      b += `<g ${anim("fl", d)}><rect x="${f(x)}" y="${y}" width="${f(tw)}" height="${th}" rx="10" fill="${t.sq[0]}" stroke="${t.border}"/>` +
        iconSvg(tool.icon, x + tw / 2 - 20, y + 22, 40, t) +
        `<text x="${f(x + tw / 2)}" y="${y + 92}" font-size="14" class="b" text-anchor="middle">${esc(tool.name)}</text>` +
        `<rect x="${f(x + tw - 18)}" y="${y + 10}" width="8" height="8" rx="1.5" fill="${t.sq[2 + (i % 3)]}"/></g>`;
    });
    await card({ name: "stack", mode, w: FULL, h, body: b, label: "Stack: " + tools.map((x) => x.name).join(", ") });
  }
}

// ---------------------------------------------------------------- 4. stats + 5. languages
const HALF_H = 410;
async function stats() {
  const T = data.totals;
  const items = [["commits", T.commits], ["PRs", T.prs], ["issues", T.issues], ["stars", T.stars], ["repos", T.repos]];
  const bw = 70, bh = 13, bg = 4, base = HALF_H - 62, stepX = (HALF - 80) / items.length;
  for (const mode of ["light", "dark"]) {
    const t = THEMES[mode];
    let b = heading(t, "stats", "");
    items.forEach(([label, v], i) => {
      const n = Math.max(1, Math.min(13, Math.round(Math.log10(v + 1) * 3.6) + 1));
      const x = 40 + i * stepX + (stepX - bw) / 2;
      for (let j = 0; j < n; j++) {
        const y = base - (j + 1) * (bh + bg) + bg;
        const col = j === n - 1 ? t.sq[4] : j % 2 ? t.sq[3] : mix(t.sq[3], t.sq[2], 0.35);
        b += `<rect x="${f(x)}" y="${y}" width="${bw}" height="${bh}" rx="2.5" fill="${col}" ${anim("d", 0.4 + i * 0.28 + j * 0.06)}/>`;
      }
      const top = base - n * (bh + bg);
      b += `<text x="${f(x + bw / 2)}" y="${top - 6}" font-size="20" class="b" text-anchor="middle" ${anim("r", 0.5 + i * 0.28 + n * 0.06)}>${fmt(v)}</text>`;
      b += `<text x="${f(x + bw / 2)}" y="${base + 26}" font-size="14" class="m" text-anchor="middle" ${anim("f", 0.4 + i * 0.28)}>${label}</text>`;
    });
    await card({ name: "stats", mode, w: HALF, h: HALF_H, body: b, sample: !real, label: `Stats: ${items.map(([l, v]) => `${v} ${l}`).join(", ")}` });
  }
}

async function languages() {
  const total = data.languages.reduce((a, l) => a + l.size, 0) || 1;
  let top = data.languages.slice(0, 4).map((l) => ({ name: l.name, pct: (l.size / total) * 100 }));
  const rest = 100 - top.reduce((a, l) => a + l.pct, 0);
  if (rest > 0.5) top.push({ name: "Other", pct: rest });
  // whole squares, largest remainder
  let ints = top.map((l) => Math.floor(l.pct)); let left = 100 - ints.reduce((a, b) => a + b, 0);
  top.map((l, i) => [l.pct - ints[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => ints[i]++);
  top = top.map((l, i) => ({ ...l, n: ints[i] })).filter((l) => l.n > 0);
  for (const mode of ["light", "dark"]) {
    const t = THEMES[mode];
    const colors = [t.sq[4], t.sq[3], t.sq[2], t.sq[1], t.mute];
    let b = heading(t, "languages", "");
    const S = 21, G = 4, gx = 40, gy = 96;
    let k = 0;
    top.forEach((l, li) => { for (let q = 0; q < l.n; q++, k++) {
      const x = gx + (k % 10) * (S + G), y = gy + Math.floor(k / 10) * (S + G);
      b += `<rect x="${x}" y="${y}" width="${S}" height="${S}" rx="3" fill="${l.name === "Other" ? colors[4] : colors[li]}" ${anim("p", 0.4 + k * 0.028)}/>`;
    } });
    top.forEach((l, li) => {
      const y = 112 + li * 40, d = 0.6 + li * 0.2;
      b += `<rect x="320" y="${y - 13}" width="15" height="15" rx="3" fill="${l.name === "Other" ? colors[4] : colors[li]}" ${anim("p", d)}/>`;
      b += `<text x="346" y="${y}" font-size="16" class="b" ${anim("r", d + 0.05)}>${esc(l.name)}</text>`;
      b += `<text x="${HALF - 40}" y="${y}" font-size="15" class="m" text-anchor="end" ${anim("r", d + 0.1)}>${l.pct.toFixed(1)}%</text>`;
    });
    b += `<text x="320" y="${HALF_H - 40}" font-size="13" class="m" ${anim("f", 1)}>1 square = 1% of my code</text>`;
    await card({ name: "languages", mode, w: HALF, h: HALF_H, body: b, sample: !real, label: "Languages: " + top.map((l) => `${l.name} ${l.pct.toFixed(1)}%`).join(", ") });
  }
}

// ---------------------------------------------------------------- 6. streak
function streaks(cal) {
  const days = [...cal].sort((a, b) => a.date.localeCompare(b.date));
  let best = { len: 0, s: -1, e: -1 }, run = 0, s = 0;
  days.forEach((d, i) => { if (d.count > 0) { if (!run) s = i; run++; if (run > best.len) best = { len: run, s, e: i }; } else run = 0; });
  let end = days.length - 1; if (end >= 0 && days[end].count === 0) end--;
  let cs = end; while (cs >= 0 && days[cs].count > 0) cs--;
  const cur = { len: end - cs, s: cs + 1, e: end };
  return { days, best, cur };
}
const shortDate = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
async function streak() {
  const { days, best, cur } = streaks(data.calendar);
  const first = new Date(days[0].date + "T00:00:00Z"), offset = first.getUTCDay();
  const P = 17, S = 13.5, x0 = 86, y0 = 118;
  const weeks = Math.ceil((days.length + offset) / 7), h = y0 + 7 * P + 52;
  for (const mode of ["light", "dark"]) {
    const t = THEMES[mode];
    let b = heading(t, "streak", "");
    let lastMonth = -1;
    days.forEach((d, i) => {
      const k = i + offset, w = Math.floor(k / 7), dow = k % 7;
      const x = x0 + w * P, y = y0 + dow * P;
      const m = new Date(d.date + "T00:00:00Z").getUTCMonth();
      if (dow === 0 && m !== lastMonth && w < weeks - 2) { lastMonth = m;
        b += `<text x="${x}" y="${y0 - 12}" font-size="12" class="m" ${anim("f", 0.2 + w * 0.02)}>${new Date(d.date + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })}</text>`; }
      b += `<rect x="${x}" y="${y}" width="${S}" height="${S}" rx="2.5" fill="${t.sq[d.level]}" ${anim("p", 0.2 + w * 0.028 + dow * 0.012)}/>`;
    });
    ["Mon", "Wed", "Fri"].forEach((lab, j) => { b += `<text x="40" y="${y0 + (1 + j * 2) * P + 11}" font-size="12" class="m" ${anim("f", 0.2)}>${lab}</text>`; });
    // longest streak lights up day by day
    if (best.len > 0) {
      const stepT = Math.min(0.09, 2.6 / best.len);
      for (let i = best.s; i <= best.e; i++) {
        const k = i + offset, x = x0 + Math.floor(k / 7) * P, y = y0 + (k % 7) * P;
        b += `<rect x="${x - 1}" y="${y - 1}" width="${S + 2}" height="${S + 2}" rx="3" fill="${t.sq[4]}" stroke="${t.text}" stroke-width="1.2" ${anim("p", 2.3 + (i - best.s) * stepT)}/>`;
      }
    }
    const px = x0 + weeks * P + 34;
    const panel = [
      [fmt(data.totals.contributions), "contributions in the last year"],
      [`${cur.len} day${cur.len === 1 ? "" : "s"}`, cur.len ? `current streak · ${shortDate(days[cur.s].date)} – ${shortDate(days[cur.e].date)}` : "current streak"],
      [`${best.len} day${best.len === 1 ? "" : "s"}`, best.len ? `longest streak · ${shortDate(days[best.s].date)} – ${shortDate(days[best.e].date)}` : "longest streak"],
    ];
    panel.forEach(([big, small], i) => {
      const y = y0 + 16 + i * 46, d = 1.2 + i * 0.3;
      b += `<text x="${px}" y="${y}" font-size="22" class="b ${i === 0 ? "acc" : ""}" ${anim("r", d)}>${esc(big)}</text>`;
      b += `<text x="${px}" y="${y + 18}" font-size="11.5" class="m" ${anim("r", d + 0.1)}>${esc(small)}</text>`;
    });
    await card({ name: "streak", mode, w: FULL, h, body: b, sample: !real, label: `Streak: ${data.totals.contributions} contributions, current streak ${cur.len} days, longest ${best.len} days` });
  }
}

// ---------------------------------------------------------------- 7. projects
async function projects() {
  for (const mode of ["light", "dark"]) {
    const t = THEMES[mode];
    let b = heading(t, "projects", "gh repo list --pinned", 40, 56);
    for (let i = 0; i < 24; i++) b += `<rect x="${FULL - 40 - (24 - i) * 14}" y="44" width="10" height="10" rx="2" fill="${t.sq[1 + (i % 4)]}" ${anim("p", 0.3 + i * 0.04)}/>`;
    await card({ name: "projects", mode, w: FULL, h: 92, body: b, label: "Projects" });
  }
  const H = 210;
  for (const [i, p] of config.projects.slice(0, 4).entries()) {
    for (const mode of ["light", "dark"]) {
      const t = THEMES[mode];
      const book = `<svg x="30" y="30" width="22" height="22" viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M5 17a3 3 0 0 1 3-3h11" fill="none" stroke="${t.mute}" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
      let b = `<g ${anim("f", 0.2)}>${book}</g>`;
      const nm = p.name.length > 26 ? p.name.slice(0, 25) + "…" : p.name;
      b += `<text x="62" y="48" font-size="21" class="b acc" ${anim("r", 0.3)}>${esc(nm)}</text>`;
      const pillX = 62 + textW(nm, 21) + 14;
      b += `<g ${anim("f", 0.5)}><rect x="${f(pillX)}" y="32" width="64" height="22" rx="11" fill="none" stroke="${t.border}"/><text x="${f(pillX + 32)}" y="47.5" font-size="12" class="m" text-anchor="middle">Public</text></g>`;
      for (let k = 0; k < 3; k++) b += `<rect x="${HALF - 70 + k * 14}" y="36" width="10" height="10" rx="2" fill="${t.sq[2 + k]}" ${anim("p", 0.6 + k * 0.12)}/>`;
      wrap(p.description, 52).slice(0, 3).forEach((ln, k) => { b += `<text x="30" y="${92 + k * 24}" font-size="15.5" ${anim("r", 0.6 + k * 0.1)}>${esc(ln)}</text>`; });
      const fy = H - 30;
      b += `<circle cx="38" cy="${fy - 5}" r="7" fill="${ACCENT}" ${anim("p", 1)}/>`;
      let tx = 54;
      b += `<text x="${tx}" y="${fy}" font-size="14" class="b" ${anim("r", 1.05)}>${esc(p.language)}</text>`;
      tx += textW(p.language, 14) + 22;
      (p.tags || []).slice(0, 3).forEach((tag, k) => { b += `<text x="${f(tx)}" y="${fy}" font-size="13.5" class="m" ${anim("r", 1.15 + k * 0.08)}>${esc(tag)}</text>`; tx += textW(tag, 13.5) + 22; });
      await card({ name: `project-${i + 1}`, mode, w: HALF, h: H, body: b, label: `${p.name}: ${p.description}` });
    }
  }
}

// ---------------------------------------------------------------- 8. links
async function links() {
  const W = 300, H = 84;
  for (const [i, l] of config.links.slice(0, 4).entries()) {
    for (const mode of ["light", "dark"]) {
      const t = THEMES[mode];
      const lw = textW(l.label, 19), total = 30 + 14 + lw, x0 = (W - total) / 2;
      let b = `<g ${anim("p", 0.2)}>${iconSvg(l.icon, x0, 22, 30, t)}</g>`;
      b += `<text x="${f(x0 + 44)}" y="${44}" font-size="19" class="b" ${anim("r", 0.35)}>${esc(l.label)}</text>`;
      const n = Math.floor(lw / 9);
      for (let k = 0; k < n; k++) b += `<rect x="${f(x0 + 44 + k * 9)}" y="56" width="6" height="6" rx="1" fill="${ACCENT}" ${anim("p", 0.5 + k * 0.05)}/>`;
      await card({ name: `link-${i + 1}`, mode, w: W, h: H, body: b, label: l.label });
    }
  }
}

// ---------------------------------------------------------------- 9. footer
async function footer() {
  const H = 190, n = 48, S = 16, G = 6;
  for (const mode of ["light", "dark"]) {
    const t = THEMES[mode];
    let b = `<text x="40" y="56" font-size="18" ${anim("f", 0.2)}><tspan class="acc b">$</tspan> <tspan class="b">git push origin main</tspan></text>`;
    for (let k = 0; k < n; k++) b += `<rect x="${40 + k * (S + G)}" y="80" width="${S}" height="${S}" rx="3" fill="${t.sq[0]}" ${anim("f", 0.5)}/>`;
    for (let k = 0; k < n; k++) b += `<rect x="${40 + k * (S + G)}" y="80" width="${S}" height="${S}" rx="3" fill="${k > n - 5 ? t.sq[4] : t.sq[3]}" ${anim("p", 0.8 + k * 0.05)}/>`;
    b += `<text x="${40 + n * (S + G) + 8}" y="94" font-size="15" class="m" ${anim("f", 0.8 + n * 0.05)}>100%</text>`;
    b += `<text x="40" y="146" font-size="18" class="b" ${anim("r", 1.2 + n * 0.05)}>Everything up-to-date</text>`;
    await card({ name: "footer", mode, w: FULL, h: H, body: b, label: "git push origin main: Everything up-to-date" });
  }
}

await header(); await about(); await stack(); await stats(); await languages(); await streak(); await projects(); await links(); await footer();

// ---------------------------------------------------------------- README.md
const pic = (name, alt, width) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" alt="${esc(alt)}" width="${width}"></picture>`;
const link = (url, inner) => `<a href="${esc(url)}">${inner}</a>`;
const T = data.totals;
const readme = [
  `<!-- Generated by profile/render.mjs. Edit profile/config.json, not this file. -->`,
  pic("header", `${config.name}: ${config.role}, ${config.location}`, "100%"),
  pic("about", "About me as a git log", "100%"),
  pic("stack", "My stack: " + config.stack.map((s) => s.name).join(", "), "100%"),
  `<p>${pic("stats", `GitHub stats: ${T.commits} commits, ${T.prs} PRs, ${T.issues} issues, ${T.stars} stars, ${T.repos} repos`, "49%")} ${pic("languages", "Languages I write", "49%")}</p>`,
  pic("streak", "Contribution streak", "100%"),
  pic("projects", "Projects", "100%"),
  `<p>${config.projects.slice(0, 4).map((p, i) => link(p.link, pic(`project-${i + 1}`, `${p.name}: ${p.description}`, "49%"))).join(" ")}</p>`,
  `<p>${config.links.slice(0, 4).map((l, i) => link(l.url, pic(`link-${i + 1}`, l.label, "23%"))).join(" ")}</p>`,
  pic("footer", "git push origin main: Everything up-to-date", "100%"),
  "",
].join("\n\n");
await writeFile(path.join(root, "README.md"), readme);

// ---------------------------------------------------------------- local preview
const names = ["header", "about", "stack", ["stats", "languages"], "streak", "projects", ["project-1", "project-2"], ["project-3", "project-4"], ["link-1", "link-2", "link-3", "link-4"], "footer"];
const col = (mode, bg) => `<div style="background:${bg};padding:24px;flex:1;min-width:0"><div style="max-width:880px;margin:auto">` +
  names.map((n) => Array.isArray(n)
    ? `<div style="display:flex;gap:2%;margin-bottom:12px">${n.map((x) => `<img src="../cards/${x}-${mode}.svg" style="width:${n.length === 4 ? 23.5 : 49}%">`).join("")}</div>`
    : `<img src="../cards/${n}-${mode}.svg" style="width:100%;display:block;margin-bottom:12px">`).join("") + `</div></div>`;
await mkdir(path.join(dir, "preview"), { recursive: true });
await writeFile(path.join(dir, "preview", "index.html"),
  `<!doctype html><meta charset="utf-8"><title>Profile preview</title><body style="margin:0;display:flex;flex-wrap:wrap">${col("dark", "#0d1117")}${col("light", "#ffffff")}</body>`);
console.log(`Rendered cards (${real ? "real data" : "sample data"}) and README.md`);
