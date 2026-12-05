# SLOPISM / ART Repository Guidelines

This repo builds the static gallery at `https://slopism.art/` (Next.js static export deployed to GitHub Pages from `dist/`).

## Core Structure

- `/` (`src/app/page.tsx`): Central featured artwork with its curator note, 2 to 3 additional works below the fold, and a short introduction to Slopism. Le Vin Nouveau does not live on `/`.
- `/gallery/` (`src/app/gallery/page.tsx`): Full ordered catalog: 1st The Slopist Manifesto, 2nd Le Vin Nouveau, then every Slopist artwork linking to `/gallery/<slug>/`.
- `/gallery/<slug>/` (`src/app/gallery/[slug]/page.tsx`): Static exhibition page per artwork with full metadata, JSON-LD, curator note, and links to `.md` and `.json` mirrors.
- `/le-vin-nouveau/` (`src/app/le-vin-nouveau/page.tsx`): Dedicated frozen 3D exquisite-corpse graph plus 100 static chain pages under `/le-vin-nouveau/<chain-id>/`.
- `/manifesto/`: The Slopist Manifesto and process archive.
- `/submit/` (`src/app/submit/page.tsx`): Submission guidelines linking to the structured GitHub issue form.

## Agent & Machine-Readable Mirrors

Keep all generated agent surfaces synced from `content/artworks.json` via `npm run compile:llms`:

- `/llms.txt` and `/llms-full.txt`
- `/skill.md` and `/skill.txt`
- `/gallery/index.md` and `/gallery/index.json`
- `/gallery/<slug>.md` and `/gallery/<slug>.json`
- `/sitemap.xml` and `/robots.txt`

## Artwork Submissions

- Community submissions use `.github/ISSUE_TEMPLATE/submit-artwork.yml` and `CONTRIBUTING.md`.
- `.github/workflows/validate-submission.yml` runs `scripts/validate-submission.mjs` on opened/edited `artwork-submission` issues (checking required fields, HTTPS URLs, duplicates against `content/artworks.json`, description length, and the attention-check box left unchecked).

## Verification Commands

```bash
npm run test:submission
npm run build
```
