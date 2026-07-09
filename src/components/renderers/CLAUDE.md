# src/components/renderers/ — Node renderers by media type

Each media type in the payload registry gets a renderer here.

## Pattern

```tsx
// TextNodeRenderer.tsx
type Props = { payload: TextPayload };

export function TextNodeRenderer({ payload }: Props) {
  return <span>{payload.text}</span>;
}
```

## Registry

`registry.ts` maps `mediaType` string → React component. `NodeRenderer.tsx` is the dispatcher:

```tsx
export function NodeRenderer({ node }: { node: NodeResponse }) {
  const Renderer = rendererRegistry[node.mediaType];
  if (!Renderer) return <UnknownNodeRenderer node={node} />;
  return <Renderer payload={node.payload} />;
}
```

Adding a new media type = add a renderer file + register it here.
