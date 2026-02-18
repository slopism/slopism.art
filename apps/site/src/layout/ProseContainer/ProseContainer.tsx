import { cn } from "@/lib/cn";

type ProseContainerProps = {
  children: React.ReactNode;
  as?: "div" | "article" | "section";
  className?: string;
};

export function ProseContainer({
  children,
  as: Tag = "div",
  className,
}: ProseContainerProps) {
  return (
    <Tag className={cn("mx-auto max-w-[38em] px-8", className)}>
      {children}
    </Tag>
  );
}
