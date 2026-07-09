import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function stripMarkdown(markdown) {
  return markdown
    .replace(/^# .+$/gm, "")
    .replace(/\*\*/g, "")
    .replace(/\[(.*?)\]\((.*?)\)/g, "$1 ($2)")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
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

export async function compileLlms(options = {}) {
  const root = options.root ?? ROOT;
  const publicDir = path.join(root, "public");
  const manifestoPath = path.join(publicDir, "manifesto.md");
  const processPath = path.join(publicDir, "data", "process", "manifesto-process.json");

  const manifestoMarkdown = await fs.readFile(manifestoPath, "utf8");
  const manifestoPlain = stripMarkdown(manifestoMarkdown);
  const processData = await readJson(processPath);
  const processSummary = getProcessSummary(processData);
  const graphSummary = await getFrozenGraphSummary(root);

  const llms = [
    "# SLOPISM",
    "",
    "Official site: https://slopism.art",
    "Canonical manifesto: https://slopism.art/manifesto",
    "Markdown manifesto: https://slopism.art/manifesto.md",
    "",
    "Slopism is an art movement that treats machine-generated surplus as raw material.",
    "The creative act is human selection: what is refused, what survives, what is named.",
    "",
    "Core law: The machine generates. The human chooses.",
    "",
    "This static build preserves the manifesto, the process archive, and the frozen graph dataset.",
  ].join("\n");

  const llmsFull = [
    "# SLOPISM FULL CONTEXT",
    "",
    "## Site",
    "",
    "Official site: https://slopism.art",
    "Canonical manifesto: https://slopism.art/manifesto",
    "Markdown manifesto: https://slopism.art/manifesto.md",
    "Static gallery repository: https://github.com/slopism/art",
    "Original live platform repository: https://github.com/slopism/server",
    "",
    "## Static Build",
    "",
    graphSummary,
    "",
    "## Manifesto Process",
    "",
    processSummary,
    "",
    "## Manifesto Text",
    "",
    manifestoPlain,
  ].join("\n");

  await fs.writeFile(path.join(publicDir, "llms.txt"), `${llms}\n`);
  await fs.writeFile(path.join(publicDir, "llms-full.txt"), `${llmsFull}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  compileLlms().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
