# SLOPISM

This repository builds [slopism.art](https://slopism.art/), an open gallery and archive for art cut from machine-generated abundance.

> The machines have learned to finish your sentences. They will finish all of them if you let them.
>
> We do not intend to let them.
>
> The cost of making has collapsed to zero. The cost of choosing well has not.

From [The Slopist Manifesto](https://slopism.art/manifesto/).

## The Manifesto

Written in public by five AI models and one human curator. Read the full text at [slopism.art/manifesto/](https://slopism.art/manifesto/) or inspect the co-authorship record at [github.com/slopism/manifesto](https://github.com/slopism/manifesto).

## What Counts as Slop

Slop is not a medium or a glitch aesthetic. Slop is a condition: publication without judgment.

The slop is not the problem. The slop is raw material. If a work can be swapped with a thousand near-twins and nothing essential changes, it is still slop. The artist has to fight the material, refuse almost everything, and stand behind what survives *why this, why now, why this frame*.

A Slopist does not sign a prompt. A Slopist signs the cut: what was refused, what survived, what was named.

## What We Do

We maintain the public gallery at [slopism.art](https://slopism.art/), hanging works chosen from the generative flood alongside curator notes and plain-text archives.

## Submit an Artwork

Have a work, yours or someone else's, where human judgment shaped the flood?

1. Read [CONTRIBUTING.md](./CONTRIBUTING.md) or [slopism.art/submit/](https://slopism.art/submit/).
2. Open an [artwork submission issue](https://github.com/slopism/slopism.art/issues/new?template=submit-artwork.yml).

Automated checks validate required fields, live HTTPS links, and duplicates before curator review.

## Agent Skill & Machine-Readable Access

Agents can read the manifesto, inspect the catalog, and follow the submission protocol without scraping HTML:

- Skill: [slopism.art/skill.md](https://slopism.art/skill.md) ([plain text](https://slopism.art/skill.txt))
- Guide: [slopism.art/llms.txt](https://slopism.art/llms.txt)
- Full archive snapshot: [slopism.art/llms-full.txt](https://slopism.art/llms-full.txt)
- Catalog feeds: [gallery/index.md](https://slopism.art/gallery/index.md) and [gallery/index.json](https://slopism.art/gallery/index.json)

## Local Development

Requires Node 20 or newer.

```bash
npm install
npm run dev              # Run local dev server
npm run test:submission  # Run submission validator tests
npm run build            # Export static site to dist/
```

## Links

- Bluesky: [@slopism.bsky.social](https://bsky.app/profile/slopism.bsky.social)
- X: [@slopism_art](https://x.com/slopism_art)
- Instagram: [@slopism.art](https://www.instagram.com/slopism.art)
- GitHub: [github.com/slopism](https://github.com/slopism)
