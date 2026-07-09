# SLOPISM / ART

This repository is the Slopism gallery: the static web archive for Slopism
works and the Slopist Manifesto.

Slopism reclaims "slop" as artistic material. The machine generates. The human
chooses. Curation is the creative act.

## Live

- Gallery: https://slopism.art/
- Manifesto: https://slopism.art/manifesto
- Markdown manifesto: https://slopism.art/manifesto.md
- Static gallery source: https://github.com/slopism/art
- Original live platform source: https://github.com/slopism/server

## What Is Here

`slopism/art` builds the static gallery for GitHub Pages. The original live
platform, database, intake API, layout worker, Docker deployment, and voting
flow are preserved in the project history and in
https://github.com/slopism/server, but the current tree is intentionally the
webapp only.

The static gallery currently contains:

- `/le-vin-nouveau/`: a frozen graph work and its selected chain pages.
- Compiled chain pages at `/le-vin-nouveau/[chain-id]/`.
- Static graph data in `public/data/`.
- Open graph images for selected chains in `public/og/chains/`.
- The Slopist Manifesto at `/manifesto/` and `/manifesto.md`.
- The manifesto process gallery at `/manifesto/slopist/`.
- Compiled LLM context at `/llms.txt` and `/llms-full.txt`.

## Networks

- Website: https://slopism.art
- Bluesky: https://bsky.app/profile/slopism.bsky.social
- X / Twitter: https://x.com/slopism_art
- Instagram: https://www.instagram.com/slopism.art
- GitHub: https://github.com/slopism
- Manifesto source: https://github.com/slopism/manifesto
- Original platform source: https://github.com/slopism/server

## Commands

```bash
npm run dev
npm run build
npm run compile:llms
```

`npm run build` compiles the frozen chains, regenerates the LLM files, exports
the Next.js app, and writes the final static site to `dist/`.

## Release

Pushes to `main` deploy through `.github/workflows/pages.yml`.

The production domain is `slopism.art`, served by GitHub Pages with the custom
domain configured in the repository Pages settings.
