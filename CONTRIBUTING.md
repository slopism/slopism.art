# Contributing to SLOPISM

Thanks for wanting to share a work with the SLOPISM gallery.

## Suggesting an Artwork

All gallery submissions go through GitHub Issues using our structured template:

- Open a submission: https://github.com/slopism/slopism.art/issues/new?template=submit-artwork.yml
- Public submission guide: https://slopism.art/submit/

### Guidelines

1. **Check the gallery first.** Browse https://slopism.art/gallery/ (or `/gallery/index.json`) to make sure the work is not already listed.
2. **One artwork per issue.** Do not bundle multiple works into a single submission.
3. **Shaped slop across any medium.** We showcase works shaped from AI and machine-generated abundance: music videos, characters, films, installations, voice instruments, autonomous systems, software, visual series, archives, or curated internet culture. You do not need to provide rejected takes unless they are already part of the work.
4. **Working public URLs.** Every submitted link must use `https://` and open publicly without paywalling the core work.
5. **Descriptive, non-promotional copy.** Write 1 to 3 clear sentences (20 to 800 characters) explaining what the piece is and how it shapes machine-generated material. Avoid hype or ad copy.
6. **Read the checklist carefully.** Check the five required confirmation boxes and leave the final attention-check box unchecked.

### What Happens Next

1. When you open or edit an `artwork-submission` issue, `.github/workflows/validate-submission.yml` runs `scripts/validate-submission.mjs`.
2. It checks required fields, URL validity, duplicate URLs against `content/artworks/*.json`, description length, and the checklist (including leaving the final box unchecked).
3. Valid submissions receive the `validation-passed` label and wait for human curator review.

## For Curators: Adding an Approved Artwork

Adding a new work takes only 2 files (or 3 with a bespoke 3D PolyCSS frame):

1. Capture a real 1600x1000 screenshot of the artwork into `public/gallery/captures/<slug>.webp`.
2. Add `content/artworks/<slug>.json` with a matching lowercase hyphenated `slug`, `embed` (`true` when the live site embeds cleanly, `false` otherwise), `stage`, `visual.image`, `curatorNote`, and `featuredSlot` (`"hero"`, `"secondary"`, or `null`).
3. Optional: add a self-contained 3D PolyCSS frame module at `src/lib/polycss/frames/<stage>.ts`.
4. Run `npm run test:submission && npm run build`. The build compiles frames, static pages, OG share cards, Markdown/JSON mirrors, `/llms.txt`, `/llms-full.txt`, `/skill.txt`, and `/sitemap.xml` directly into `dist/` and verifies every output via `check:dist`.
5. Verify locally and merge to `main` to deploy to GitHub Pages.
