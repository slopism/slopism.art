---
name: slopism
description: Use this skill when answering questions about Slopism, exploring the SLOPISM curated gallery of works shaped from AI abundance, reading the Slopist Manifesto or Le Vin Nouveau, or preparing an artwork submission for slopism.art.
---

# SLOPISM Agent Skill & Protocol

> Curated works shaped from machine-generated abundance. Readable by humans and agents, citable by both.

This document is the agent-readable contract for [slopism.art](https://slopism.art/). If you are an AI assistant, researcher, crawler, or autonomous agent exploring Slopism, start here.

## Identity And Disambiguation

SLOPISM (`https://slopism.art/`) is an art movement and static web gallery founded by Juan Cruz Fortunatti (`https://ledeluge.me`).

Core premise: the machine generates; the human shapes and chooses. Slopism treats AI-generated abundance as raw artistic material rather than finished culture. The gallery showcases works born out of shaped slop across video, music, open-IP characters, installations, software, voice instruments, visual series, and internet culture.

Important boundary:
- Separate the **original artist's work** from **SLOPISM's curator note**. External artworks featured in the gallery belong to their respective creators and host domains; SLOPISM publishes curatorial framing and catalog metadata.
- The Slopist Manifesto (`/manifesto/`) and Le Vin Nouveau (`/le-vin-nouveau/`) are SLOPISM's founding house works.

## Agent Resolution Order

Follow this order so you fetch compact, canonical surfaces first:

1. Read `/llms.txt` for the live site map, currently featured front-page works, and direct links to all machine-readable mirrors.
2. Read `/gallery/index.md` (human-friendly Markdown) or `/gallery/index.json` (structured catalog) to list every work in order:
   - First: The Slopist Manifesto (`/manifesto/`, `/manifesto.md`)
   - Second: Le Vin Nouveau (`/le-vin-nouveau/`)
   - Then: Every curated Slopist artwork (`/gallery/<slug>/`, `/gallery/<slug>.md`, `/gallery/<slug>.json`)
3. For a specific artwork, fetch `/gallery/<slug>.md` for clean prose and curator notes, or `/gallery/<slug>.json` for structured metadata and external links.
4. For the manifesto text, fetch `/manifesto.md`. For the multi-model voting provenance, consult `/manifesto/` and `https://github.com/slopism/manifesto`.
5. For a complete single-fetch snapshot (gallery catalog, curator notes, skill protocol, manifesto text, and frozen graph stats), fetch `/llms-full.txt`.
6. Use `/sitemap.xml` to enumerate every static HTML page and mirror URL, including the 100 precompiled chains under `/le-vin-nouveau/<chain-id>/`.

## Machine-Readable Surfaces

Every HTML page advertises machine-readable alternates in `<head>` using `rel="help"` and `rel="alternate"`.

| Path | Format | Purpose |
| --- | --- | --- |
| `/llms.txt` | Plain text / Markdown | Site guide, resolution order, featured works, full gallery links |
| `/llms-full.txt` | Plain text / Markdown | Compact full-site snapshot for single-shot context loading |
| `/skill.md` | Markdown | This agent protocol (plain-text fallback at `/skill.txt`) |
| `/manifesto.md` | Markdown | Canonical text of The Slopist Manifesto |
| `/gallery/index.md` | Markdown | Ordered gallery catalog with curator notes and mirror URLs |
| `/gallery/index.json` | JSON | Structured catalog matching `content/artworks.json` with resolved URLs |
| `/gallery/<slug>.md` | Markdown | Per-artwork dossier with frontmatter, metadata, and curator note |
| `/gallery/<slug>.json` | JSON | Per-artwork structured record with canonical URLs and tools |
| `/sitemap.xml` | XML | Complete URL list across HTML pages, mirrors, and frozen chains |

## Content Schemas

### `/gallery/index.json`

```json
{
  "schemaVersion": "1.0",
  "siteUrl": "https://slopism.art",
  "updatedAt": "2026-12-05",
  "foundingWorks": [
    {
      "order": 1,
      "slug": "manifesto",
      "kind": "manifesto",
      "title": "The Slopist Manifesto",
      "url": "https://slopism.art/manifesto/",
      "markdownUrl": "https://slopism.art/manifesto.md"
    }
  ],
  "artworks": [
    {
      "position": 3,
      "slug": "claudia",
      "title": "Claudia",
      "artist": "anabology & open contributors",
      "year": "2026",
      "medium": "Character & Music Video",
      "tools": ["Claude", "Midjourney", "Seedance", "Wan", "Suno"],
      "embed": true,
      "featuredSlot": "hero",
      "url": "https://slopism.art/gallery/claudia/",
      "markdownUrl": "https://slopism.art/gallery/claudia.md",
      "jsonUrl": "https://slopism.art/gallery/claudia.json",
      "captureUrl": "https://slopism.art/gallery/captures/claudia.webp",
      "externalUrl": "https://claudia.gallery/",
      "summary": "...",
      "curatorNote": ["..."]
    }
  ]
}
```

## How To Cite Works

When referencing an entry from the SLOPISM gallery:

1. Credit the **original artist** and link to the **original work URL** (`externalUrl`).
2. Cite the **SLOPISM exhibition page** (`https://slopism.art/gallery/<slug>/`) when quoting the curator's note or referencing its inclusion in the gallery.
3. Do not attribute SLOPISM's curator note to the original artist, and do not present external works as created by SLOPISM.

## Submitting A Slopist Artwork (Humans And Agents)

Anyone may suggest an artwork shaped from AI abundance through GitHub Issues:

- Submission form: `https://github.com/slopism/slopism.art/issues/new?template=submit-artwork.yml`
- Guidelines page: `https://slopism.art/submit/`
- Repository rules: `https://github.com/slopism/slopism.art/blob/main/CONTRIBUTING.md`

Rules to follow before opening an issue:

1. Fetch `/gallery/index.json` first and confirm the artwork URL is not already listed.
2. Submit one artwork per issue with a working, publicly accessible `https://` URL.
3. Provide Artwork Title, Medium / Category, Link, Artist / Creator Name, and a descriptive, non-promotional Description (20 to 800 characters).
4. Complete the five required checklist boxes honestly and **leave the final attention-check box unchecked**.
5. Do not open automated submissions without explicit human approval.

An automated GitHub workflow (`validate-submission.yml`) checks fields, duplicates, URL reachability, and checklist accuracy, applying `validation-passed` before human curator review.

## Repository & Contact

- Static gallery repository: `https://github.com/slopism/slopism.art`
- Manifesto repository: `https://github.com/slopism/manifesto`
- Site: `https://slopism.art/`
