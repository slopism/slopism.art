import { cn } from "@/lib/cn";

type ViewportSectionProps = {
  children: React.ReactNode;
  label?: string;
  className?: string;
};

export function ViewportSection({
  children,
  label,
  className,
}: ViewportSectionProps) {
  return (
    <section
      aria-label={label}
      className={cn(
        "h-screen flex flex-col items-center justify-center px-8 relative z-10",
        className,
      )}
    >
      {children}
    </section>
  );
}
