---
name: browser-state-check
description: Persistent Playwright feedback loop for fast browser state checks with saved screenshots. Use when iterating UI and you need reload plus screenshot cycles on localhost without relaunching the browser each run.
---

# Browser State Check

## Overview

Use one persistent headed Playwright session and queue lightweight commands to reload and capture screenshots after each UI change.

## Non-Negotiable Rule

For browser-based feedback, always capture a screenshot and report its saved file path.

- After reload/navigation, do not rely on visual memory alone.
- Prefer a command that reloads and captures in one step.
- If a screenshot fails, treat the check as incomplete and rerun.

## Workflow

1. Start the site dev server if needed.

```bash
npm run dev --workspace=@slopism/site
```

2. Start one persistent browser session.

```bash
npm run graph:live
```

3. After each UI change, queue a reload + screenshot.

```bash
npm run graph:check -- <label>
```

4. Use split commands when needed.

```bash
npm run graph:reload
npm run graph:shot -- <label>
```

5. Inspect the newest capture.

```bash
ls -1t context/codex-graph-iteration/graph-*.png | head -1
```

6. Stop the persistent session when done.

```bash
npm run graph:quit
```

## Command Reference

- `graph:live`: Launch one persistent headed Playwright browser at `/le-vin-nouveau`.
- `graph:reload`: Queue reload in the running live session.
- `graph:shot -- <label>`: Queue screenshot in the running live session.
- `graph:snap -- <label>`: Queue reload, wait, and screenshot in one command.
- `graph:check -- <label>`: Preferred default alias for `graph:snap`.
- `graph:quit`: Queue graceful shutdown for the live session.

## Troubleshooting

- Restart the live loop if commands are queued but no new screenshots appear.
- Verify queue directory is draining: `context/codex-graph-iteration/.live-queue`.
- Keep exactly one `graph:live` session running to avoid multi-window drift.
