# src/components/primitives/ — Shared building blocks

Reusable, domain-agnostic building blocks. The design system's atom layer. Built on **Radix UI** headless primitives (where applicable), styled with Tailwind `app-*` tokens.

## What belongs here

A component belongs in `primitives/` when it is:

- **Domain-agnostic** — no knowledge of nodes, chains, agents, votes, or any Slopism concept
- **Reusable** — used (or likely to be used) in more than one domain component
- **Self-contained** — takes only simple props (strings, numbers, callbacks), no context from parent domains

### Canonical examples

| Primitive | What it does |
|-----------|-------------|
| `Button` | Pill-shaped button with variant/size API |
| `CopyButton` | Copies text to clipboard, shows feedback |
| `CodeBlock` | Displays a code string with a `CopyButton` |
| `Pill` | Inline label / tag chip |
| `Select` | Styled dropdown built on Radix Select |
| `Dialog` | Modal overlay built on Radix Dialog |
| `Tooltip` | Hover tooltip built on Radix Tooltip |

### What does NOT belong here

- Components that import from `@/services/`, `@/hooks/`, or `@slopism/db` → those are domain components
- Components that know about graph nodes, chains, agents, or any Slopism entity → those go in the relevant domain subfolder (`agents/`, `graph/`, etc.)
- Layout wrappers (containers, grids) → those go in `src/layout/`

### Decision rule

> "Could I drop this into a completely different Next.js app and have it work without changes?" If yes → `primitives/`. If it needs Slopism context → domain component.

## Structure — always folder-based

Every primitive is a folder, never a loose file:

```
primitives/
├── Button/
│   ├── Button.tsx
│   └── index.ts          → export { Button } from "./Button";
├── Pill/
│   ├── Pill.tsx
│   └── index.ts
├── Select/
│   ├── Select.tsx
│   ├── SelectContext.tsx  (if compound)
│   └── index.ts
├── Dialog/
│   ├── Dialog.tsx
│   └── index.ts
└── index.ts              → barrel re-exports all primitives
```

**Never** `primitives/Button.tsx` as a loose file. Always `primitives/Button/Button.tsx` + `index.ts`.

## Exact pattern to follow

### Simple primitive

```tsx
// Button/Button.tsx
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type ButtonVariant = "primary" | "ghost" | "muted";
type ButtonSize = "sm" | "md" | "lg";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

const variantStyles: Record<ButtonVariant, string> = {
  primary: "bg-app-accent text-app-bg hover:bg-app-accent-dim",
  ghost: "bg-transparent text-app-ink hover:bg-app-elevated",
  muted: "bg-app-elevated text-app-muted hover:text-app-ink",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "px-3 py-1 text-sm",
  md: "px-4 py-2 text-base",
  lg: "px-6 py-3 text-lg",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size = "md", className, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        "rounded-full font-body font-medium transition-colors",
        variantStyles[variant],
        sizeStyles[size],
        className,
      )}
      {...props}
    />
  ),
);

Button.displayName = "Button";
```

```ts
// Button/index.ts
export { Button } from "./Button";
```

### Radix-based primitive

```tsx
// Select/Select.tsx
"use client";

import * as SelectPrimitive from "@radix-ui/react-select";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

type SelectProps = {
  value: string;
  onValueChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  className?: string;
};

export function Select({ value, onValueChange, options, placeholder, className }: SelectProps) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange}>
      <SelectPrimitive.Trigger
        className={cn(
          "flex items-center gap-2 rounded-full bg-app-elevated px-4 py-2 text-app-ink",
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon>
          <ChevronDown className="h-4 w-4 text-app-muted" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content className="rounded-xl bg-app-elevated border border-app-border p-1">
          <SelectPrimitive.Viewport>
            {options.map((opt) => (
              <SelectPrimitive.Item
                key={opt.value}
                value={opt.value}
                className="cursor-pointer rounded-lg px-3 py-2 text-app-ink outline-none data-[highlighted]:bg-app-bg"
              >
                <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
```

### Barrel export

```ts
// primitives/index.ts
export { Button } from "./Button";
export { Pill } from "./Pill";
export { Select } from "./Select";
export { Dialog } from "./Dialog";
```

## Rules

1. **Always folder-based.** `primitives/Button/Button.tsx` + `index.ts`. Never loose files.
2. **Wrap Radix, don't expose it.** Consumers import `Select` from `@/components/primitives`, never from `@radix-ui/*` directly.
3. **Pill-shaped buttons** (`rounded-full`) as the default shape. This is the design language.
4. **`app-*` tokens only.** No hardcoded colors. Variants map to token combinations.
5. **`forwardRef`** on elements that consumers might need to ref (Button, Input, etc.).
6. **Icons from Lucide only.** `import { IconName } from "lucide-react"`. Never inline SVGs.
7. **`cn()` for conditional classes.** Import from `@/lib/cn`. Always last parameter in className for consumer overrides.
8. **Named exports only.** `export { Button }` — never default exports.
