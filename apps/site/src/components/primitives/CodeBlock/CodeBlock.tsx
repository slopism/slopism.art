import { cn } from "@/lib/cn";
import { CopyButton } from "@/components/primitives/CopyButton";

type CodeBlockProps = {
  text: string;
  className?: string;
};

export function CodeBlock({ text, className }: CodeBlockProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-3",
        "rounded-xl bg-app-elevated border border-app-border",
        "px-4 py-3",
        className,
      )}
    >
      <code className="font-display text-sm text-app-ink flex-1 overflow-x-auto">
        {text}
      </code>
      <CopyButton text={text} />
    </div>
  );
}
