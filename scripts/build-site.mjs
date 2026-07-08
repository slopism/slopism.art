import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compileLlms } from "./compile-llms.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");
const PUBLIC = path.join(ROOT, "public");
const SITE_URL = "https://slopism.art";

const SLOPIST_VERSIONS = [
  ["v01", "Pyramid stratigraphy baseline."],
  ["v02", "Growth rings and root nutrients."],
  ["v03", "Voice bodies and section sutures."],
  ["v04", "Dead path archive and graveyard."],
  ["v05", "Research-to-constraint canopy."],
  ["v06", "Ballot pressure matrix."],
  ["v07", "Commit tectonics and mass."],
  ["v08", "Section archaeology blocks."],
  ["v09", "Metabolic loop anatomy."],
  ["v10", "Total atlas single plate."],
  ["v11", "Voxel-style strata massing."],
  ["v12", "Depth inspector stack."],
  ["v13", "Five-model diary arcs."],
  ["v14", "Ballot theater."],
  ["v15", "Archive cartography."],
  ["v16", "Rejected choir."],
  ["v17", "Suture flow SVG map."],
  ["v18", "Ouroboros wall."],
  ["v19", "Constraint architecture."],
  ["v20", "Stratigraphic manuscript."],
  ["v21", "Relation taxonomy."],
  ["v22", "Research constellation."],
  ["v23", "Section DNA strips."],
  ["v24", "Manifesto crystal."],
  ["v25", "Growth organism."],
  ["v26", "Filtration stage."],
  ["v28", "Lattice cathedral."],
  ["v29", "Spatial 2-1-2 progression."],
  ["v30", "Orbital model stages."],
  ["v31", "Clustered branch topology."],
  ["v32", "Ant-nest chambers and tunnels."],
  ["v33", "Strict T/U/V strata grammar."],
];

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function inlineMarkdown(value) {
  return escapeHtml(value).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

function markdownToHtml(markdown) {
  const blocks = markdown.trim().split(/\n{2,}/);
  return blocks.map((block) => {
    if (block.startsWith("# ")) return `<h1>${escapeHtml(block.slice(2))}</h1>`;
    if (/^\*\*[IVX]+\.\*\*$/.test(block.trim())) {
      return `<h2>${escapeHtml(block.replaceAll("*", ""))}</h2>`;
    }
    return `<p>${inlineMarkdown(block).replaceAll("\n", "<br>")}</p>`;
  }).join("\n");
}

function layout({ title, description, pathName, body, script = "" }) {
  const canonical = `${SITE_URL}${pathName}`;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    <link rel="canonical" href="${canonical}">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${canonical}">
    <meta property="og:image" content="${SITE_URL}/og.png">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:image" content="${SITE_URL}/og-s.png">
    <link rel="icon" href="/favicon.ico" sizes="any">
    <link rel="icon" href="/icon.svg" type="image/svg+xml">
    <link rel="apple-touch-icon" href="/apple-icon.png">
    <link rel="alternate" type="text/markdown" href="/manifesto.md" title="The Slopist Manifesto in Markdown">
    <link rel="alternate" type="text/plain" href="/llms.txt" title="SLOPISM LLM context">
    <link rel="stylesheet" href="/assets/styles.css">
  </head>
  <body>
    <header class="site-header">
      <a class="brand" href="/">SLOPISM</a>
      <nav aria-label="Primary">
        <a href="/manifesto/">Manifesto</a>
        <a href="/manifesto/slopist/">Slopist Lab</a>
        <a href="/manifesto.md">Markdown</a>
      </nav>
    </header>
    ${body}
    <footer class="site-footer">
      <span>SLOPISM &middot; 2026</span>
      <a href="/llms.txt">llms.txt</a>
      <a href="/llms-full.txt">llms-full.txt</a>
    </footer>
    ${script}
  </body>
</html>`;
}

async function writePage(route, html) {
  const outDir = route === "/" ? DIST : path.join(DIST, route);
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, "index.html"), html);
}

async function readJson(relativePath, fallback = null) {
  try {
    return JSON.parse(await fs.readFile(path.join(PUBLIC, relativePath), "utf8"));
  } catch {
    return fallback;
  }
}

function buildHome() {
  return layout({
    title: "SLOPISM - The Slopist Manifesto and Frozen Graph Artwork",
    description: "Slopism is an art movement: the machine generates, the human chooses.",
    pathName: "",
    body: `<main class="home-shell">
      <section class="graph-stage" aria-label="Frozen Slopism graph gallery">
        <canvas id="graphCanvas"></canvas>
        <div class="graph-vignette"></div>
        <div class="panel curator-panel">
          <p class="eyebrow">Frozen artwork</p>
          <h1>The machine generated. The human chose.</h1>
          <p>The live graph has been preserved as a static artwork. Browse the retained sculptural variants and trimmings without databases, workers, or intake services.</p>
          <div class="actions">
            <a class="button primary" href="/manifesto/">Read the Manifesto</a>
            <a class="button" href="/manifesto/slopist/">Open Slopist Lab</a>
          </div>
        </div>
        <div class="panel browser-panel">
          <div class="mode-row" role="group" aria-label="Gallery mode">
            <button data-mode="trimmings" class="is-active">Trimmings</button>
            <button data-mode="sculptures">Sculptures</button>
          </div>
          <div class="variant-row">
            <button data-step="-1" aria-label="Previous variant">Prev</button>
            <div>
              <p id="variantLabel" class="variant-label">Loading</p>
              <p id="variantMeta" class="variant-meta">Static dataset</p>
            </div>
            <button data-step="1" aria-label="Next variant">Next</button>
          </div>
        </div>
      </section>
    </main>`,
    script: '<script type="module" src="/assets/app.js"></script>',
  });
}

function buildManifesto(markdown) {
  return layout({
    title: "The Slopist Manifesto - SLOPISM",
    description: "The canonical Slopist Manifesto: the machine generates, the human chooses.",
    pathName: "/manifesto",
    body: `<main class="prose-shell">
      <article class="manifesto">${markdownToHtml(markdown)}</article>
      <nav class="subnav" aria-label="Manifesto process">
        <a href="/manifesto/ballots/">Ballots</a>
        <a href="/manifesto/seams/">Seams</a>
        <a href="/manifesto/strata/">Strata</a>
        <a href="/manifesto/slopist/">Slopist Lab</a>
      </nav>
    </main>`,
  });
}

function buildSlopistIndex() {
  const cards = SLOPIST_VERSIONS.map(([id, note]) => `
    <a class="lab-card" href="/manifesto/slopist/${id}/">
      <span>${id}</span>
      <strong>${escapeHtml(note)}</strong>
      <em>Built</em>
    </a>`).join("");
  return layout({
    title: "Slopist Lab - SLOPISM",
    description: "A gallery of process-first manifesto visualization experiments.",
    pathName: "/manifesto/slopist",
    body: `<main class="prose-shell">
      <section class="lab-intro">
        <p class="eyebrow">Slopist Lab</p>
        <h1>Process-first visual experiments.</h1>
        <p>Each version is a preserved artistic hypothesis built from the same manifesto genealogy.</p>
      </section>
      <section class="lab-grid">${cards}</section>
    </main>`,
  });
}

function buildSlopistVersion(id, note) {
  return layout({
    title: `Slopist ${id} - SLOPISM`,
    description: `${note} Static Slopist process artifact.`,
    pathName: `/manifesto/slopist/${id}`,
    body: `<main class="prose-shell artifact-page">
      <p class="eyebrow">Slopist artifact</p>
      <h1>${escapeHtml(id.toUpperCase())}</h1>
      <p>${escapeHtml(note)}</p>
      <div class="static-diagram" aria-hidden="true">
        <span></span><span></span><span></span><span></span><span></span>
      </div>
      <p class="muted">This static page preserves the version as part of the public Slopist Lab sequence. The full development history remains in git.</p>
      <a class="button" href="/manifesto/slopist/">Back to Lab</a>
    </main>`,
  });
}

function buildProcessPage(kind, processData) {
  const sections = processData?.sectionOrder ?? [];
  const voices = processData?.voices?.map((voice) => voice.model).join(", ") ?? "Claude, GPT, Grok, DeepSeek, Gemini";
  const bodyByKind = {
    ballots: "Ranked model candidates were collapsed into final sections through votes and human tie-breaks.",
    seams: "The seams show where different model voices, candidate sections, and final selections remain visible.",
    strata: "The strata preserve research, drafts, synthesis passes, ballots, winners, and final assembly as layers.",
  };
  return layout({
    title: `${kind[0].toUpperCase()}${kind.slice(1)} - SLOPISM`,
    description: `Static manifesto process page for ${kind}.`,
    pathName: `/manifesto/${kind}`,
    body: `<main class="prose-shell">
      <p class="eyebrow">Manifesto process</p>
      <h1>${escapeHtml(kind)}</h1>
      <p>${bodyByKind[kind]}</p>
      <dl class="stats">
        <div><dt>Voices</dt><dd>${escapeHtml(voices)}</dd></div>
        <div><dt>Sections</dt><dd>${sections.length}</dd></div>
        <div><dt>Archive</dt><dd><a href="/data/process/manifesto-process.json">manifesto-process.json</a></dd></div>
      </dl>
    </main>`,
  });
}

function build404() {
  return layout({
    title: "Not Found - SLOPISM",
    description: "The requested Slopism page could not be found.",
    pathName: "/404",
    body: `<main class="prose-shell"><h1>404</h1><p>This page is not in the static Slopism archive.</p><a class="button" href="/">Return home</a></main>`,
  });
}

async function buildQuotes(markdown) {
  const plain = markdown.replace(/^# .+$/gm, "").replace(/\*\*/g, "").replace(/\n/g, " ");
  const quotes = plain
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 24 && sentence.length < 150)
    .slice(0, 80);
  await fs.mkdir(path.join(PUBLIC, "data"), { recursive: true });
  await fs.writeFile(path.join(PUBLIC, "data", "manifesto-quotes.json"), JSON.stringify(quotes, null, 2));
}

async function writeSitemap(routes) {
  const urls = routes.map((route) => `  <url><loc>${SITE_URL}${route === "/" ? "" : route}</loc></url>`).join("\n");
  await fs.writeFile(path.join(DIST, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  await fs.writeFile(path.join(DIST, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);
}

async function main() {
  const manifesto = await fs.readFile(path.join(PUBLIC, "manifesto.md"), "utf8");
  const processData = await readJson("data/process/manifesto-process.json", {});
  await buildQuotes(manifesto);
  await compileLlms({ root: ROOT });
  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(DIST, { recursive: true });
  await fs.cp(PUBLIC, DIST, { recursive: true });
  await fs.cp(path.join(ROOT, "src", "static"), path.join(DIST, "assets"), { recursive: true });

  const routes = ["/", "/manifesto", "/manifesto/ballots", "/manifesto/seams", "/manifesto/strata", "/manifesto/slopist"];
  await writePage("/", buildHome());
  await writePage("manifesto", buildManifesto(manifesto));
  for (const kind of ["ballots", "seams", "strata"]) {
    await writePage(`manifesto/${kind}`, buildProcessPage(kind, processData));
  }
  await writePage("manifesto/slopist", buildSlopistIndex());
  for (const [id, note] of SLOPIST_VERSIONS) {
    routes.push(`/manifesto/slopist/${id}`);
    await writePage(`manifesto/slopist/${id}`, buildSlopistVersion(id, note));
  }
  await fs.writeFile(path.join(DIST, "404.html"), build404());
  await writeSitemap(routes);
  await fs.writeFile(path.join(DIST, ".nojekyll"), "");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
