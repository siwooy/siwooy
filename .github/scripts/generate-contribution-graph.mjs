// Generates the profile's SVGs in a clean, minimal style: GitHub-native
// white / near-black cards with a hairline border, Inter type, a
// monochrome contribution graph and small link buttons.
//
// Outputs (light + "-dark" variants of each):
//   dist/header.svg               profile card (avatar, name, tagline)
//   dist/link-<key>.svg           one button per entry in LINKS
//   dist/contribution-graph.svg   animated contribution graph
//
// Usage: GITHUB_TOKEN=... GITHUB_USER=... node generate-contribution-graph.mjs

import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ASSETS = join(dirname(fileURLToPath(import.meta.url)), "..", "assets");

// Profile content. To add a link, add an entry here and a matching
// <a><picture> block in README.md pointing at link-<key>.svg.
export const PROFILE = {
  name: "Siwoo",
  tagline: "Building from curiosity to product.",
  meta: ["Computer Science", "Machine Learning", "Student"],
  // true: show the GitHub avatar; false: show a monogram of the first letter
  useAvatar: false,
};

export const LINKS = [
  { key: "website", label: "siwoo.lol" },
  { key: "meredic", label: "Meredic" },
];

const LEVEL = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

// Neutral palettes matched to GitHub's own light and dark surfaces.
export const THEMES = {
  light: {
    card: "#FFFFFF",
    border: "#D1D9E0",
    ink: "#1F2328",
    muted: "#59636E",
    faint: "#8C959F",
    levels: ["#EFF2F5", "#C9D1D9", "#8C959F", "#59636E", "#1F2328"],
  },
  dark: {
    card: "#0D1117",
    border: "#3D444D",
    ink: "#F0F6FC",
    muted: "#9198A1",
    faint: "#656C76",
    levels: ["#151B23", "#2F363F", "#545D68", "#9198A1", "#F0F6FC"],
  },
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FONT = `Inter, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif`;
const WIDTH = 840;

// Advance widths of Inter Medium for ASCII 32..126, in em. Used to size
// the link buttons to their label.
const INTER_500 = [0.27,0.3,0.49,0.64,0.65,0.99,0.65,0.31,0.37,0.37,0.52,0.67,0.3,0.46,0.3,0.37,0.65,0.42,0.62,0.63,0.66,0.6,0.63,0.57,0.63,0.63,0.3,0.32,0.67,0.67,0.67,0.53,0.98,0.71,0.66,0.73,0.72,0.6,0.59,0.75,0.74,0.27,0.58,0.69,0.57,0.91,0.76,0.77,0.64,0.77,0.65,0.65,0.65,0.74,0.71,1,0.7,0.7,0.64,0.37,0.37,0.37,0.48,0.46,0.34,0.57,0.62,0.58,0.62,0.59,0.38,0.62,0.6,0.25,0.25,0.56,0.25,0.89,0.6,0.6,0.62,0.62,0.39,0.54,0.34,0.6,0.57,0.83,0.56,0.58,0.56,0.44,0.35,0.44,0.67];

function textWidth(str, size) {
  let em = 0;
  for (const ch of str) em += INTER_500[ch.charCodeAt(0) - 32] ?? 0.6;
  return em * size;
}

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function fontFaces(weights = [400, 500, 600]) {
  return weights
    .map((w) => {
      const data = readFileSync(join(ASSETS, `inter-${w}.woff2`)).toString("base64");
      return `@font-face { font-family: "Inter"; font-weight: ${w}; src: url(data:font/woff2;base64,${data}) format("woff2"); }`;
    })
    .join("\n");
}

const MOTION = `
.in { opacity: 0; animation: in 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) forwards; }
@keyframes in {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
  .in, .c { opacity: 1 !important; animation: none !important; }
}`;

export async function fetchCalendar(login, token) {
  const query = `query($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays { date contributionCount contributionLevel weekday }
          }
        }
      }
    }
  }`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "contribution-graph-generator",
    },
    body: JSON.stringify({ query, variables: { login } }),
  });
  if (!res.ok) throw new Error(`GraphQL request failed: ${res.status} ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(`GraphQL errors: ${JSON.stringify(json.errors)}`);
  return json.data.user.contributionsCollection.contributionCalendar;
}

// Returns the avatar as a data URI, or null so the card falls back to an initial.
export async function fetchAvatar(login) {
  try {
    const res = await fetch(`https://github.com/${login}.png?size=200`);
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "image/png";
    const data = Buffer.from(await res.arrayBuffer()).toString("base64");
    return `data:${type};base64,${data}`;
  } catch {
    return null;
  }
}

export function renderHeader(theme, fonts, avatar) {
  const height = 176;
  const r = 44;
  const cx = 40 + r;
  const cy = height / 2;
  const textX = cx + r + 28;

  const face = avatar && PROFILE.useAvatar
    ? `<image href="${avatar}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" clip-path="url(#av)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${theme.levels[0]}"/>` +
      `<text class="mono" x="${cx}" y="${cy + 13}" text-anchor="middle">${escape(PROFILE.name[0])}</text>`;

  const meta = PROFILE.meta.map(escape).join(`<tspan fill="${theme.border}">&#160;&#160;/&#160;&#160;</tspan>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}">
<defs><clipPath id="av"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath></defs>
<style>
${fonts}
.name { font: 600 30px ${FONT}; letter-spacing: -0.025em; fill: ${theme.ink}; }
.tag { font: 400 16px ${FONT}; letter-spacing: -0.005em; fill: ${theme.muted}; }
.meta { font: 500 12px ${FONT}; letter-spacing: 0.01em; fill: ${theme.faint}; }
.mono { font: 600 36px ${FONT}; letter-spacing: -0.02em; fill: ${theme.ink}; }
${MOTION}
</style>
<rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${height - 1}" rx="12" fill="${theme.card}" stroke="${theme.border}"/>
<g class="in">
  ${face}
  <circle cx="${cx}" cy="${cy}" r="${r - 0.5}" fill="none" stroke="${theme.border}"/>
</g>
<g class="in" style="animation-delay:0.08s"><text class="name" x="${textX}" y="${cy - 10}">${escape(PROFILE.name)}</text></g>
<g class="in" style="animation-delay:0.16s"><text class="tag" x="${textX}" y="${cy + 17}">${escape(PROFILE.tagline)}</text></g>
<g class="in" style="animation-delay:0.24s"><text class="meta" x="${textX}" y="${cy + 43}">${meta}</text></g>
</svg>`;
}

export function renderLink(label, theme, fonts) {
  const size = 13;
  const padX = 14;
  const gap = 7;
  const arrow = 8;
  const height = 32;
  const width = Math.ceil(padX + textWidth(label, size) + gap + arrow + padX);
  const ax = width - padX - arrow;
  const ay = (height - arrow) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<style>
${fonts}
.l { font: 500 ${size}px ${FONT}; fill: ${theme.ink}; }
</style>
<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="${(height - 1) / 2}" fill="${theme.card}" stroke="${theme.border}"/>
<text class="l" x="${padX}" y="${height / 2 + 4.5}">${escape(label)}</text>
<path d="M${ax} ${ay + arrow} L${ax + arrow} ${ay} M${ax + 2} ${ay} H${ax + arrow} V${ay + arrow - 2}" fill="none" stroke="${theme.faint}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
}

export function renderGraph(calendar, theme, fonts) {
  const { weeks, totalContributions } = calendar;
  const cell = 11;
  const gap = 3;
  const pitch = cell + gap;
  const gridWidth = weeks.length * pitch - gap;
  const left = Math.round((WIDTH - gridWidth) / 2) + 14; // room for day labels
  const right = left + gridWidth;
  const top = 92;
  const gridBottom = top + 7 * pitch - gap;
  const height = gridBottom + 56;

  let rects = "";
  weeks.forEach((week, x) => {
    for (const day of week.contributionDays) {
      const y = day.weekday;
      const level = LEVEL[day.contributionLevel] ?? 0;
      // diagonal fade-in, then a slow diagonal shimmer
      const cascade = (0.3 + (x + y) * 0.014).toFixed(3);
      const shimmer = ((x + y) * 0.05).toFixed(3);
      rects +=
        `<rect class="c" x="${left + x * pitch}" y="${top + y * pitch}" ` +
        `width="${cell}" height="${cell}" rx="2" fill="${theme.levels[level]}" ` +
        `style="animation-delay:${cascade}s,${shimmer}s">` +
        `<title>${day.date}: ${day.contributionCount}</title></rect>`;
    }
  });

  let monthLabels = "";
  let lastMonth = -1;
  let lastLabelX = -10;
  weeks.forEach((week, x) => {
    const month = Number(week.contributionDays[0].date.slice(5, 7)) - 1;
    if (month !== lastMonth) {
      if (x - lastLabelX >= 3 && x < weeks.length - 2) {
        monthLabels += `<text class="t" x="${left + x * pitch}" y="${top - 10}">${MONTHS[month]}</text>`;
        lastLabelX = x;
      }
      lastMonth = month;
    }
  });

  const dayLabels = [["Mon", 1], ["Wed", 3], ["Fri", 5]]
    .map(([name, row]) => `<text class="t" x="${left - 32}" y="${top + row * pitch + cell - 2}">${name}</text>`)
    .join("");

  // "Less [] [] [] [] [] More" legend, right-aligned under the grid
  const legendY = gridBottom + 22;
  const swatches = theme.levels
    .map((fill, i) => `<rect x="${right - 32 - (5 - i) * pitch}" y="${legendY - 9}" width="${cell}" height="${cell}" rx="2" fill="${fill}"/>`)
    .join("");
  const legend =
    `<text class="t" x="${right - 36 - 5 * pitch}" y="${legendY}" text-anchor="end">Less</text>` +
    swatches +
    `<text class="t" x="${right}" y="${legendY}" text-anchor="end">More</text>`;

  const count = totalContributions.toLocaleString("en-US");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}">
<style>
${fonts}
.title { font: 600 16px ${FONT}; letter-spacing: -0.01em; fill: ${theme.ink}; }
.title .m { font-weight: 400; fill: ${theme.muted}; }
.t { font: 400 10px ${FONT}; fill: ${theme.faint}; }
.c {
  opacity: 0;
  animation: fade 0.5s ease-out forwards, shimmer 9s ease-in-out infinite;
}
@keyframes fade { to { opacity: 1; } }
@keyframes shimmer {
  0%, 8%, 100% { opacity: 1; }
  4% { opacity: 0.55; }
}
${MOTION}
</style>
<rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${height - 1}" rx="12" fill="${theme.card}" stroke="${theme.border}"/>
<g class="in">
  <text class="title" x="${left - 32}" y="46">${count}<tspan class="m"> contributions in the last year</tspan></text>
</g>
${monthLabels}
${dayLabels}
${rects}
<g class="in" style="animation-delay:0.4s">${legend}</g>
</svg>`;
}

async function main() {
  const token = process.env.GITHUB_TOKEN;
  const login = process.env.GITHUB_USER;
  if (!token || !login) throw new Error("GITHUB_TOKEN and GITHUB_USER must be set");

  const [calendar, avatar] = await Promise.all([
    fetchCalendar(login, token),
    PROFILE.useAvatar ? fetchAvatar(login) : null,
  ]);
  const fonts = fontFaces();
  const linkFonts = fontFaces([500]);
  mkdirSync("dist", { recursive: true });
  for (const [suffix, theme] of [["", THEMES.light], ["-dark", THEMES.dark]]) {
    writeFileSync(`dist/header${suffix}.svg`, renderHeader(theme, fonts, avatar));
    writeFileSync(`dist/contribution-graph${suffix}.svg`, renderGraph(calendar, theme, fonts));
    for (const link of LINKS) {
      writeFileSync(`dist/link-${link.key}${suffix}.svg`, renderLink(link.label, theme, linkFonts));
    }
  }
  console.log(`Rendered ${calendar.weeks.length} weeks (${calendar.totalContributions} contributions) for ${login}`);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  await main();
}
