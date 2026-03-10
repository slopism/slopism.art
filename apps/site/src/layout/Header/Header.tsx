import Link from "next/link";
import { cn } from "@/lib/cn";

type HeaderProps = {
  /** Additional content shown before the default header actions. */
  children?: React.ReactNode;
  showBack?: boolean;
  showManifestoLink?: boolean;
  className?: string;
};

export function Header({
  className,
  children,
  showBack = true,
  showManifestoLink = true,
}: HeaderProps) {
  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50",
        "flex items-center justify-between px-4 py-4 sm:px-6 sm:py-5 md:px-8",
        "bg-[rgba(10,10,15,0.85)] backdrop-blur-[20px]",
        "border-b border-[rgba(31,31,42,0.5)]",
        className,
      )}
    >
      <Link
        href="/"
        className="font-display font-bold text-[0.8125rem] tracking-[0.15em] text-app-accent hover:opacity-80 transition-opacity"
      >
        SLOPISM
      </Link>
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        {children ? (
          <div className="min-w-0">{children}</div>
        ) : showBack ? (
          <Link
            href="/"
            className="font-body text-[0.8125rem] text-app-subtle hover:text-app-muted transition-colors"
          >
            &larr; Back
          </Link>
        ) : null}
        {showManifestoLink ? (
          <Link
            href="/manifesto"
            className={[
              "inline-flex items-center justify-center rounded-full border border-app-border bg-app-elevated/70 px-3 py-1.5",
              "font-display text-[0.5625rem] tracking-[0.14em] uppercase text-app-accent transition-colors",
              "hover:border-app-accent-dim hover:text-app-ink",
              "sm:px-3.5 sm:text-[0.625rem]",
            ].join(" ")}
          >
            <span className="sm:hidden">Manifesto</span>
            <span className="hidden sm:inline">Read the Manifesto</span>
          </Link>
        ) : null}
      </div>
    </header>
  );
}
