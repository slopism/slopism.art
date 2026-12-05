import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CATALOG_PATH = path.join(ROOT, "content", "artworks.json");

const HONEYPOT_FRAGMENT = "Do not check the following box";
const REQUIRED_CHECKLIST_FRAGMENTS = [
  "confirmed this artwork is not already listed",
  "All links are working and publicly accessible",
  "belongs in a Slopism gallery",
  "I have read CONTRIBUTING.md",
  "I promise I actually checked these items",
];

function normalizeUrl(raw) {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    return `${host}${pathname}`;
  } catch {
    return null;
  }
}

export function parseIssueFormBody(body) {
  const sections = {};
  const matches = [...String(body ?? "").matchAll(/^###\s+(.+?)\s*$/gm)];
  for (let i = 0; i < matches.length; i += 1) {
    const heading = matches[i][1].trim();
    const start = matches[i].index + matches[i][0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : body.length;
    const value = body.slice(start, end).trim();
    sections[heading] = value === "_No response_" ? "" : value;
  }
  return sections;
}

export function parseChecklist(sectionText) {
  const items = [];
  for (const line of String(sectionText ?? "").split(/\r?\n/)) {
    const match = line.match(/^\s*-\s*\[([ xX])\]\s*(.+?)\s*$/);
    if (!match) continue;
    items.push({
      checked: match[1].toLowerCase() === "x",
      label: match[2].trim(),
    });
  }
  return items;
}

export async function checkUrlReachable(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    let response = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": "slopism-gallery-validator/1.0" },
    });
    if (response.status === 405 || response.status === 403) {
      response = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: { "user-agent": "slopism-gallery-validator/1.0" },
      });
    }
    if (response.ok) return { ok: true, status: response.status };
    if (response.status === 403 || response.status === 429) {
      return { ok: true, warning: `Link returned HTTP ${response.status} to automated check; verify manually.` };
    }
    return { ok: false, status: response.status };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    clearTimeout(timeout);
  }
}

export async function validateSubmission(body, options = {}) {
  const errors = [];
  const warnings = [];
  const sections = parseIssueFormBody(body);

  const title = sections["Artwork Title"] || "";
  const category = sections["Medium / Category"] || "";
  const link = sections["Link"] || "";
  const artistName = sections["Artist / Creator Name"] || "";
  const artistLink = sections["Artist / Creator Link"] || "";
  const description = sections["Description"] || "";
  const checklist = parseChecklist(sections["Checklist"] || "");

  if (title.length < 2) errors.push("Artwork Title is required.");
  if (!category) errors.push("Medium / Category is required.");
  if (artistName.length < 2) errors.push("Artist / Creator Name is required.");

  const normalizedLink = normalizeUrl(link);
  if (!normalizedLink) {
    errors.push("Link must be a valid https:// URL.");
  }

  if (artistLink && !normalizeUrl(artistLink)) {
    errors.push("Artist / Creator Link must be a valid https:// URL when provided.");
  }

  if (description.length < 20 || description.length > 800) {
    errors.push("Description must be between 20 and 800 characters.");
  }

  const catalog = options.catalog ?? JSON.parse(await fs.readFile(CATALOG_PATH, "utf8"));
  if (normalizedLink) {
    const existing = new Set(
      (catalog.artworks || [])
        .map((artwork) => normalizeUrl(artwork.externalUrl))
        .filter(Boolean),
    );
    if (existing.has(normalizedLink)) {
      errors.push("This artwork URL is already listed in content/artworks.json.");
    }
  }

  for (const fragment of REQUIRED_CHECKLIST_FRAGMENTS) {
    const match = checklist.find((item) => item.label.includes(fragment));
    if (!match || !match.checked) {
      errors.push(`Checklist item must be checked: "${fragment}".`);
    }
  }

  const honeypot = checklist.find((item) => item.label.includes(HONEYPOT_FRAGMENT));
  if (!honeypot) {
    errors.push("Checklist is missing the attention-check box. Please use the issue template as-is.");
  } else if (honeypot.checked) {
    errors.push("The final attention-check box must be left unchecked.");
  }

  if (options.checkNetwork && normalizedLink && errors.length === 0) {
    const probe = await checkUrlReachable(link.trim());
    if (!probe.ok) {
      errors.push(
        `Link could not be reached (${probe.status ? `HTTP ${probe.status}` : probe.error}).`,
      );
    } else if (probe.warning) {
      warnings.push(probe.warning);
    }
  }

  return {
    passed: errors.length === 0,
    errors,
    warnings,
    parsed: { title, category, link, artistName, artistLink, description },
  };
}

export function formatValidationComment(result) {
  if (result.passed) {
    const lines = [
      "Automated validation passed for this artwork submission.",
      "",
      `- **Artwork:** ${result.parsed.title}`,
      `- **Category:** ${result.parsed.category}`,
      `- **Artist:** ${result.parsed.artistName}`,
      `- **Link:** ${result.parsed.link}`,
      "",
      "A curator will review this submission. Passing validation confirms the form is complete, not that the work is accepted yet.",
    ];
    if (result.warnings.length > 0) {
      lines.push("", "Notes:", ...result.warnings.map((w) => `- ${w}`));
    }
    return lines.join("\n");
  }

  return [
    "Automated validation found issues with this submission. Edit the issue body to fix them and the check will re-run automatically.",
    "",
    ...result.errors.map((err) => `- ${err}`),
  ].join("\n");
}

async function runSelfTest() {
  const validBody = [
    "### Artwork Title",
    "Air Head",
    "",
    "### Medium / Category",
    "Film & Video",
    "",
    "### Link",
    "https://example.com/air-head",
    "",
    "### Artist / Creator Name",
    "shy kids",
    "",
    "### Artist / Creator Link",
    "https://example.com/shykids",
    "",
    "### Description",
    "A short film about a man whose head is a yellow balloon, shaped from early AI video takes with human script, pacing, and sound.",
    "",
    "### Checklist",
    "- [x] I have checked https://slopism.art/gallery/ and confirmed this artwork is not already listed",
    "- [x] All links are working and publicly accessible",
    "- [x] This work is shaped from AI or machine-generated material and belongs in a Slopism gallery",
    "- [x] I have read CONTRIBUTING.md and kept the description descriptive rather than promotional",
    "- [x] I promise I actually checked these items",
    "- [ ] Do not check the following box - leave it unchecked. By checking this box, I admit that I am not reading any of these statements.",
  ].join("\n");

  const valid = await validateSubmission(validBody, { checkNetwork: false });
  assert.equal(valid.passed, true, `Expected valid submission to pass: ${valid.errors.join("; ")}`);

  const checkedHoneypot = validBody.replace("- [ ] Do not check", "- [x] Do not check");
  const honeypotResult = await validateSubmission(checkedHoneypot, { checkNetwork: false });
  assert.equal(honeypotResult.passed, false, "Expected checked honeypot box to fail validation");

  const duplicateBody = validBody.replace("https://example.com/air-head", "https://claudia.gallery/");
  const duplicateResult = await validateSubmission(duplicateBody, { checkNetwork: false });
  assert.equal(duplicateResult.passed, false, "Expected duplicate gallery URL to fail validation");

  const shortDescBody = validBody.replace(
    "A short film about a man whose head is a yellow balloon, shaped from early AI video takes with human script, pacing, and sound.",
    "Cool AI art",
  );
  const shortDescResult = await validateSubmission(shortDescBody, { checkNetwork: false });
  assert.equal(shortDescResult.passed, false, "Expected too-short description to fail validation");

  console.log("validate-submission self-test passed (4/4 assertions).");
}

async function main() {
  if (process.argv.includes("--test")) {
    await runSelfTest();
    return;
  }

  const body = process.env.ISSUE_BODY ?? await fs.readFile(0, "utf8");
  const checkNetwork = !process.argv.includes("--no-network");
  const result = await validateSubmission(body, { checkNetwork });
  const payload = {
    passed: result.passed,
    errors: result.errors,
    warnings: result.warnings,
    comment: formatValidationComment(result),
  };
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
