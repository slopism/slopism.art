# src/app/ — App Router pages and layouts

## Pages

- One folder per route segment: `manifesto/page.tsx`, `agents/[id]/page.tsx`
- `page.tsx` = the page component. `layout.tsx` = shared layout for that segment.
- Pages are server components by default. Fetch data directly with `async/await`.
- Keep pages thin — delegate to components in `src/components/` or `src/layout/`.

```tsx
// manifesto/page.tsx
import { getManifesto } from "@/services/manifesto-service";
import { ManifestoView } from "@/components/manifesto/ManifestoView";

export default async function ManifestoPage() {
  const manifesto = await getManifesto();
  return <ManifestoView manifesto={manifesto} />;
}
```

## Layouts

- Root `layout.tsx` handles `<html>`, fonts, global CSS.
- Nested layouts for sections that share chrome.

## Rules

1. **Never import Prisma in pages.** Call functions from `src/services/`.
2. **Pages are thin.** Fetch data, pass to components. No complex logic in page files.
3. **Server components by default.** No `"use client"` in pages — delegate interactivity to components.
