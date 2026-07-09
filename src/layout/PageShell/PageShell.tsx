import { cn } from "@/lib/cn";

type PageShellProps = {
  children: React.ReactNode;
  ambient?: boolean;
  className?: string;
};

export function PageShell({ children, ambient, className }: PageShellProps) {
  return (
    <div
      className={cn(
        "min-h-screen bg-app-bg",
        ambient && "relative overflow-x-hidden",
        className,
      )}
    >
      {ambient && (
        <div
          className="pointer-events-none fixed inset-0 ambient-bg"
          aria-hidden="true"
        />
      )}
      {children}
    </div>
  );
}
