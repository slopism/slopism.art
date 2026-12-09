import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadGalleryCatalog } from "./catalog.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SITE_URL = "https://slopism.art";
const ISSUE_FORM_URL =
  "https://github.com/slopism/slopism.art/issues/new?template=submit-artwork.yml";

function absoluteUrl(pathname) {
  if (/^https?:\/\//.test(pathname)) return pathname;
  return `${SITE_URL}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}

function stripMarkdown(markdown) {
  return markdown
    .replace(/^---[\s\S]*?---\n*/m, "")
    .replace(/^# .+$/gm, "")
    .replace(/\*\*/g, "")
    .replace(/\[(.*?)\]\((.*?)\)/g, "$1 ($2)")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function yamlQuote(value) {
  return JSON.stringify(String(value ?? ""));
}

async function readJson(filePath, fallback = null) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function getProcessSummary(processData) {
  if (!processData) return "Manifesto process data is unavailable in this build.";
  const voices = processData.voices?.map((voice) => voice.model).join(", ") ?? "unknown";
  const sections = processData.sectionOrder?.length ?? 0;
  const ballots = Array.isArray(processData.ballots) ? processData.ballots.length : 0;
  return [
    `Process dataset generated at ${processData.generatedAt ?? "unknown"}.`,
    `Voices: ${voices}.`,
    `Final manifesto sections: ${sections}.`,
    `Recorded ballot groups: ${ballots}.`,
  ].join("\n");
}

async function getFrozenGraphSummary(root) {
  const dataDir = path.join(root, "public", "data");
  const nodes = await readJson(path.join(dataDir, "nodes.json"));
  const edges = await readJson(path.join(dataDir, "edges.json"));
  const octree = await readJson(path.join(dataDir, "octree", "index.json"));
  const bestChains = await readJson(path.join(dataDir, "best-chains.json"), []);
  const newSamples = await readJson(path.join(dataDir, "sample-new.json"), []);
  const randomSamples = await readJson(path.join(dataDir, "sample-random.json"), []);
  const hotSamples = await readJson(path.join(dataDir, "sample-hot.json"), []);
  const sculpture = await readJson(path.join(dataDir, "sculptures.json"));
  const trimming = await readJson(path.join(dataDir, "trimmings.json"));
  const lines = [];

  if (nodes && edges && octree) {
    lines.push(
      `Frozen graph archive: ${Object.keys(nodes).length} positioned nodes, ` +
      `${edges.length} edges, ${octree.cellIds?.length ?? 0} octree cells.`,
    );
    lines.push(
      `Curated best-chain archive: ${bestChains.length} ranked chains generated from voted nonnegative edges.`,
    );
    lines.push(
      `Historical chain pools: ${newSamples.length} new, ${randomSamples.length} random, ${hotSamples.length} hot.`,
    );
  }
  if (sculpture) {
    lines.push(
      `Sculpture gallery: ${sculpture.variants?.length ?? 0} variants, ` +
      `${sculpture.positions?.length ?? 0} source positions.`,
    );
  }
  if (trimming) {
    lines.push(
      `Trimming gallery: ${trimming.variants?.length ?? 0} variants, ` +
      `${trimming.positions?.length ?? 0} source positions.`,
    );
  }

  return lines.length > 0 ? lines.join("\n") : "Frozen graph datasets are not present.";
}

function buildArtworkRecord(artwork, edition) {
  return {
    schemaVersion: "1.0",
    edition,
    position: edition,
    slug: artwork.slug,
    title: artwork.title,
    subtitle: artwork.subtitle,
    artist: artwork.artist,
    artistUrl: artwork.artistUrl ?? null,
    year: artwork.year,
    medium: artwork.medium,
    tools: artwork.tools ?? [],
    embed: Boolean(artwork.embed),
    featuredSlot: artwork.featuredSlot ?? null,
    addedAt: artwork.addedAt,
    url: absoluteUrl(`/gallery/${artwork.slug}/`),
    markdownUrl: absoluteUrl(`/gallery/${artwork.slug}.md`),
    jsonUrl: absoluteUrl(`/gallery/${artwork.slug}.json`),
    captureUrl: artwork.visual?.image ? absoluteUrl(artwork.visual.image) : null,
    ogImageUrl: absoluteUrl(`/og/gallery/${artwork.slug}.jpg`),
    externalUrl: artwork.externalUrl,
    summary: artwork.summary,
    curatorNote: artwork.curatorNote,
    highlights: artwork.highlights ?? [],
    relatedLinks: artwork.relatedLinks ?? [],
    citation: {
      artworkCredit: `${artwork.title} by ${artwork.artist} (${artwork.year})`,
      originalUrl: artwork.externalUrl,
      slopismPageUrl: absoluteUrl(`/gallery/${artwork.slug}/`),
      boundary: "The artwork belongs to its original creator; the curator note reflects SLOPISM's editorial framing.",
    },
  };
}

function renderArtworkMarkdown(artwork, edition) {
  const record = buildArtworkRecord(artwork, edition);
  const posLabel = `No. ${String(edition).padStart(2, "0")}`;
  const lines = [
    "---",
    `edition: ${edition}`,
    `position: ${edition}`,
    `slug: ${yamlQuote(record.slug)}`,
    `title: ${yamlQuote(record.title)}`,
    `artist: ${yamlQuote(record.artist)}`,
    `year: ${yamlQuote(record.year)}`,
    `medium: ${yamlQuote(record.medium)}`,
    `url: ${yamlQuote(record.url)}`,
    `external_url: ${yamlQuote(record.externalUrl)}`,
    `json_mirror: ${yamlQuote(record.jsonUrl)}`,
    `added_at: ${yamlQuote(record.addedAt)}`,
    "---",
    "",
    `# ${record.title}`,
    "",
    `> ${record.subtitle}`,
    "",
    `- **Gallery Edition:** ${posLabel}`,
    `- **Artist:** ${record.artist}${record.artistUrl ? ` (${record.artistUrl})` : ""}`,
    `- **Year:** ${record.year}`,
    `- **Medium:** ${record.medium}`,
    ...(record.tools.length > 0 ? [`- **Machines & Materials:** ${record.tools.join(", ")}`] : []),
    `- **Original Work:** ${record.externalUrl}`,
    `- **SLOPISM Exhibition Page:** ${record.url}`,
    `- **JSON Mirror:** ${record.jsonUrl}`,
    "",
    "## Summary",
    "",
    record.summary,
    "",
    "## Curator's Note",
    "",
    ...record.curatorNote.flatMap((paragraph) => [paragraph, ""]),
  ];

  if (record.highlights.length > 0) {
    lines.push("## Notes on the Work", "");
    for (const item of record.highlights) {
      lines.push(`- ${item}`);
    }
    lines.push("");
  }

  lines.push(
    "## Citation & Boundary",
    "",
    `${record.citation.boundary} Cite ${record.externalUrl} for the work itself and ${record.url} for this curator note.`,
    "",
    "## Navigate",
    "",
    `- Gallery index (Markdown): ${absoluteUrl("/gallery/index.md")}`,
    `- Gallery index (JSON): ${absoluteUrl("/gallery/index.json")}`,
    `- Site guide: ${absoluteUrl("/llms.txt")}`,
    `- Agent protocol: ${absoluteUrl("/skill.md")}`,
    `- Submit a work: ${absoluteUrl("/submit/")}`,
    "",
  );

  return lines.join("\n");
}

function renderGalleryIndexMarkdown(catalog) {
  const foundingWorks = [...(catalog.foundingWorks ?? [])].sort((a, b) => a.order - b.order);
  const artworks = catalog.artworks ?? [];

  const lines = [
    "# SLOPISM Gallery Index",
    "",
    `> ${catalog.meta.description}`,
    "",
    `Updated: ${catalog.meta.updatedAt}`,
    `Gallery HTML: ${absoluteUrl("/gallery/")}`,
    `Gallery JSON: ${absoluteUrl("/gallery/index.json")}`,
    `Site guide: ${absoluteUrl("/llms.txt")}`,
    `Agent protocol: ${absoluteUrl("/skill.md")}`,
    `Submit an artwork: ${absoluteUrl("/submit/")} (${ISSUE_FORM_URL})`,
    "",
    "## Founding Works",
    "",
  ];

  for (const work of foundingWorks) {
    lines.push(
      `- **${work.title}** (Founding, ${work.year}, ${work.medium})`,
      `  - Page: ${absoluteUrl(work.href)}`,
      `  - Plain text / Markdown: ${absoluteUrl(work.markdownHref)}`,
      `  - Artist: ${work.artist}`,
      `  - Note: ${work.curatorNote}`,
      "",
    );
  }

  lines.push("## Curated Slopist Artworks", "");

  for (const [index, artwork] of artworks.entries()) {
    const edition = index + 1;
    const record = buildArtworkRecord(artwork, edition);
    lines.push(
      `### No. ${String(edition).padStart(2, "0")}. ${record.title}`,
      "",
      `- **Artist:** ${record.artist} (${record.year})`,
      `- **Medium:** ${record.medium}`,
      ...(record.tools.length > 0 ? [`- **Tools:** ${record.tools.join(", ")}`] : []),
      ...(record.featuredSlot ? [`- **Front Page Slot:** ${record.featuredSlot}`] : []),
      `- **HTML:** ${record.url}`,
      `- **Markdown:** ${record.markdownUrl}`,
      `- **JSON:** ${record.jsonUrl}`,
      `- **Original Work:** ${record.externalUrl}`,
      `- **Summary:** ${record.summary}`,
      `- **Curator's Note:** ${record.curatorNote.join(" ")}`,
      "",
    );
  }

  return lines.join("\n");
}

function buildGalleryIndexJson(catalog) {
  const foundingWorks = [...(catalog.foundingWorks ?? [])]
    .sort((a, b) => a.order - b.order)
    .map((work) => ({
      order: work.order,
      slug: work.slug,
      kind: work.kind,
      title: work.title,
      subtitle: work.subtitle,
      artist: work.artist,
      year: work.year,
      medium: work.medium,
      url: absoluteUrl(work.href),
      markdownUrl: absoluteUrl(work.markdownHref),
      curatorNote: work.curatorNote,
    }));

  const artworks = (catalog.artworks ?? []).map((artwork, index) =>
    buildArtworkRecord(artwork, index + 1),
  );

  return {
    schemaVersion: "1.0",
    siteUrl: SITE_URL,
    title: catalog.meta.title,
    description: catalog.meta.description,
    updatedAt: catalog.meta.updatedAt,
    entryPoints: {
      galleryHtml: absoluteUrl("/gallery/"),
      galleryMarkdown: absoluteUrl("/gallery/index.md"),
      galleryJson: absoluteUrl("/gallery/index.json"),
      llmsTxt: absoluteUrl("/llms.txt"),
      llmsFullTxt: absoluteUrl("/llms-full.txt"),
      skillMd: absoluteUrl("/skill.md"),
      submitPage: absoluteUrl("/submit/"),
      submitIssueForm: ISSUE_FORM_URL,
    },
    foundingWorks,
    artworks,
  };
}

export async function compileLlms(options = {}) {
  const root = options.root ?? ROOT;
  const publicDir = path.join(root, "public");
  const outDir = options.outDir ?? path.join(root, "dist");
  const galleryOutDir = path.join(outDir, "gallery");
  const manifestoPath = path.join(publicDir, "manifesto.md");
  const skillPath = path.join(publicDir, "skill.md");
  const processPath = path.join(publicDir, "data", "process", "manifesto-process.json");

  const catalog = await loadGalleryCatalog(root);

  const manifestoMarkdown = await fs.readFile(manifestoPath, "utf8");
  const manifestoPlain = stripMarkdown(manifestoMarkdown);
  const skillMarkdown = await fs.readFile(skillPath, "utf8").catch(() => "");
  const processData = await readJson(processPath);
  const processSummary = getProcessSummary(processData);
  const graphSummary = await getFrozenGraphSummary(root);

  await fs.mkdir(galleryOutDir, { recursive: true });

  // Clean stale generated .md / .json mirrors inside dist/gallery/
  const existingGalleryFiles = await fs.readdir(galleryOutDir).catch(() => []);
  for (const fileName of existingGalleryFiles) {
    if (fileName.endsWith(".md") || fileName.endsWith(".json")) {
      await fs.rm(path.join(galleryOutDir, fileName), { force: true });
    }
  }

  // Write gallery index mirrors and per-artwork mirrors directly to dist/
  const galleryIndexMd = renderGalleryIndexMarkdown(catalog);
  const galleryIndexJson = buildGalleryIndexJson(catalog);
  await fs.writeFile(path.join(galleryOutDir, "index.md"), `${galleryIndexMd.trim()}\n`, "utf8");
  await fs.writeFile(
    path.join(galleryOutDir, "index.json"),
    `${JSON.stringify(galleryIndexJson, null, 2)}\n`,
    "utf8",
  );

  for (const [index, artwork] of (catalog.artworks ?? []).entries()) {
    const edition = index + 1;
    const md = renderArtworkMarkdown(artwork, edition);
    const record = buildArtworkRecord(artwork, edition);
    await fs.writeFile(path.join(galleryOutDir, `${artwork.slug}.md`), `${md.trim()}\n`, "utf8");
    await fs.writeFile(
      path.join(galleryOutDir, `${artwork.slug}.json`),
      `${JSON.stringify(record, null, 2)}\n`,
      "utf8",
    );
  }

  // Write plain-text fallback mirror for skill.md directly to dist/
  if (skillMarkdown) {
    await fs.writeFile(path.join(outDir, "skill.txt"), `${skillMarkdown.trim()}\n`, "utf8");
  }

  const foundingWorks = [...(catalog.foundingWorks ?? [])].sort((a, b) => a.order - b.order);
  const artworks = catalog.artworks ?? [];
  const hero = artworks.find((item) => item.featuredSlot === "hero") ?? artworks[0];
  const secondary = artworks.filter((item) => item.slug !== hero?.slug && item.featuredSlot === "secondary");

  const llmsLines = [
    "# SLOPISM",
    "",
    "> An art movement and curated gallery of works shaped from machine-generated abundance.",
    "> Core law: The machine generates. The human shapes and chooses.",
    "",
    "SLOPISM showcases works born out of shaped slop across video, music, installations, open characters, voice instruments, and software. Every gallery piece has a static exhibition page with a curator note plus Markdown and JSON mirrors for autonomous agents.",
    "",
    "## Agent Resolution Order",
    "",
    "1. Read `/skill.md` for identity boundaries, schemas, citation rules, and artwork submission instructions.",
    "2. Fetch `/gallery/index.md` or `/gallery/index.json` for the complete ordered gallery catalog.",
    "3. Fetch `/gallery/<slug>.md` or `/gallery/<slug>.json` for any specific artwork and its curator note.",
    "4. Fetch `/manifesto.md` for the full text of The Slopist Manifesto.",
    "5. Fetch `/llms-full.txt` when you need the entire site snapshot in one request.",
    "",
    "## Navigate (Machine-Readable)",
    "",
    `- [Agent protocol & skill](/skill.md): ${absoluteUrl("/skill.md")} (text fallback: ${absoluteUrl("/skill.txt")})`,
    `- [Gallery Markdown index](/gallery/index.md): ${absoluteUrl("/gallery/index.md")}`,
    `- [Gallery JSON index](/gallery/index.json): ${absoluteUrl("/gallery/index.json")}`,
    `- [Markdown manifesto](/manifesto.md): ${absoluteUrl("/manifesto.md")}`,
    `- [Full compact snapshot](/llms-full.txt): ${absoluteUrl("/llms-full.txt")}`,
    `- [XML sitemap](/sitemap.xml): ${absoluteUrl("/sitemap.xml")}`,
    "",
    "## Front Page Showcase",
    "",
  ];

  if (hero) {
    llmsLines.push(
      `- **Featured Hero: ${hero.title}** by ${hero.artist} (${hero.year}, ${hero.medium})`,
      `  ${absoluteUrl(`/gallery/${hero.slug}/`)} | ${absoluteUrl(`/gallery/${hero.slug}.md`)} | ${absoluteUrl(`/gallery/${hero.slug}.json`)} | Source: ${hero.externalUrl}`,
    );
  }
  for (const item of secondary) {
    llmsLines.push(
      `- **Also on View: ${item.title}** by ${item.artist} (${item.year}, ${item.medium})`,
      `  ${absoluteUrl(`/gallery/${item.slug}/`)} | ${absoluteUrl(`/gallery/${item.slug}.md`)} | ${absoluteUrl(`/gallery/${item.slug}.json`)} | Source: ${item.externalUrl}`,
    );
  }

  llmsLines.push("", "## Founding Works", "");
  for (const work of foundingWorks) {
    llmsLines.push(
      `- [${work.title}](${absoluteUrl(work.href)}): ${work.subtitle} (plain text: ${absoluteUrl(work.markdownHref)})`,
    );
  }
  llmsLines.push("", "## Curated Gallery Editions", "");
  for (const [index, artwork] of artworks.entries()) {
    const edition = index + 1;
    llmsLines.push(
      `${edition}. [No. ${String(edition).padStart(2, "0")} ${artwork.title}](${absoluteUrl(`/gallery/${artwork.slug}/`)}) by ${artwork.artist} (${artwork.year}): ${artwork.summary} ([md](${absoluteUrl(`/gallery/${artwork.slug}.md`)}) | [json](${absoluteUrl(`/gallery/${artwork.slug}.json`)}) | [source](${artwork.externalUrl}))`,
    );
  }

  llmsLines.push(
    "",
    "## Site Sections",
    "",
    `- [Front Page (/)](${absoluteUrl("/")}): Featured artwork, curated highlights, and introduction to Slopism.`,
    `- [Gallery (/gallery/)](${absoluteUrl("/gallery/")}): Manifesto first, then every Slopist artwork, with Le Vin Nouveau unnumbered after StarQuest.`,
    `- [The Slopist Manifesto (/manifesto/)](${absoluteUrl("/manifesto/")}): Co-authored by five AI models via blind voting with human tiebreaks.`,
    `- [Le Vin Nouveau (/le-vin-nouveau/)](${absoluteUrl("/le-vin-nouveau/")}): Frozen 3D exquisite-corpse text graph and 100 surviving chain pages.`,
    `- [Submit an Artwork (/submit/)](${absoluteUrl("/submit/")}): Guidelines and link to the structured GitHub submission form.`,
    "",
    "## Submit an Artwork",
    "",
    `- Guidelines: ${absoluteUrl("/submit/")}`,
    `- GitHub Issue Form: ${ISSUE_FORM_URL}`,
    "- Repository Contributing Guide: https://github.com/slopism/slopism.art/blob/main/CONTRIBUTING.md",
    "- Check `/gallery/index.json` for duplicates first, keep descriptions factual (20 to 800 chars), and leave the final checklist honeypot box unchecked.",
    "",
    "## Citation & Boundaries",
    "",
    "Credit the original artist and link the external source URL for any featured work. Cite `slopism.art/gallery/<slug>/` when quoting SLOPISM's curator note.",
    "",
    "## Repositories",
    "",
    "- Static gallery: https://github.com/slopism/slopism.art",
    "- Manifesto voting provenance: https://github.com/slopism/manifesto",
    "",
  );

  const llmsFullLines = [
    "# SLOPISM FULL CONTEXT",
    "",
    "> Compact full-site snapshot for AI assistants and autonomous agents.",
    "",
    "## Site",
    "",
    `Official site: ${SITE_URL}`,
    `Gallery: ${absoluteUrl("/gallery/")}`,
    `Canonical manifesto: ${absoluteUrl("/manifesto/")}`,
    `Markdown manifesto: ${absoluteUrl("/manifesto.md")}`,
    `Le Vin Nouveau: ${absoluteUrl("/le-vin-nouveau/")}`,
    `Submit an artwork: ${absoluteUrl("/submit/")}`,
    `GitHub submission form: ${ISSUE_FORM_URL}`,
    `Agent protocol: ${absoluteUrl("/skill.md")}`,
    "Static gallery repository: https://github.com/slopism/slopism.art",
    "",
    "---",
    "",
    galleryIndexMd.trim(),
    "",
    "---",
    "",
    "## Agent Skill & Protocol",
    "",
    skillMarkdown ? stripMarkdown(skillMarkdown) : "Skill file not present.",
    "",
    "---",
    "",
    "## Le Vin Nouveau Static Archive",
    "",
    graphSummary,
    "",
    "---",
    "",
    "## Manifesto Process",
    "",
    processSummary,
    "",
    "---",
    "",
    "## Manifesto Text",
    "",
    manifestoPlain,
    "",
  ];

  await fs.writeFile(path.join(outDir, "llms.txt"), `${llmsLines.join("\n").trim()}\n`, "utf8");
  await fs.writeFile(path.join(outDir, "llms-full.txt"), `${llmsFullLines.join("\n").trim()}\n`, "utf8");

  console.log(
    `Compiled dist/llms.txt, dist/llms-full.txt, dist/skill.txt, dist/gallery/index.{md,json}, and ${artworks.length} per-artwork .{md,json} mirrors.`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  compileLlms().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
