import { cn } from "@/lib/cn";

type HeaderProps = {
  /** Content for the right slot. Defaults to "← Back" link. */
  children?: React.ReactNode;
  className?: string;
};

export function Header({ className, children }: HeaderProps) {
  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50",
        "flex items-center justify-between px-8 py-5",
        className,
      )}
      style={{
        background: "rgba(10, 10, 15, 0.85)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        borderBottom: "1px solid rgba(31, 31, 42, 0.5)",
      }}
    >
      <a
        href="/"
        className="font-display font-bold text-[0.8125rem] tracking-[0.15em] text-app-accent hover:opacity-80 transition-opacity"
      >
        SLOPISM
      </a>
      <div className="flex items-center gap-3">
        {children ?? (
          <a
            href="/"
            className="font-body text-[0.8125rem] text-app-subtle hover:text-app-muted transition-colors"
          >
            &larr; Back
          </a>
        )}
      </div>
    </header>
  );
}
