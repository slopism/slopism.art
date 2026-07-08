# SLOPISM

Static site for the Slopist Manifesto and frozen graph artwork.

The project history preserves the full live graph, database, intake API, layout
worker, and deployment experiments. The current tree is intentionally small:
it builds a static artifact for GitHub Pages.

## Commands

```bash
npm run build
npm run dev
npm run compile:llms
```

`npm run build` writes the final site to `dist/`.

## Public URLs

- `/` - frozen graph/gallery artwork
- `/manifesto/` - rendered manifesto
- `/manifesto.md` - markdown manifesto
- `/manifesto/slopist/` - process gallery
- `/llms.txt` and `/llms-full.txt` - compiled LLM context
