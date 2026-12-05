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
      <nav aria-label="Primary navigation" className="flex min-w-0 items-center gap-4 sm:gap-6">
        {children ? <div className="min-w-0">{children}</div> : null}
        <Link
          href="/gallery/"
          className="font-display text-[0.625rem] tracking-[0.14em] uppercase text-app-muted transition-colors hover:text-app-ink sm:text-[0.6875rem]"
        >
          Gallery
        </Link>
        {showManifestoLink ? (
          <Link
            href="/manifesto/"
            className="font-display text-[0.625rem] tracking-[0.14em] uppercase text-app-muted transition-colors hover:text-app-ink sm:text-[0.6875rem]"
          >
            Manifesto
          </Link>
        ) : null}
        <Link
          href="/submit/"
          className="font-display text-[0.625rem] tracking-[0.14em] uppercase text-app-muted transition-colors hover:text-app-ink sm:text-[0.6875rem]"
        >
          Submit
        </Link>
      </nav>
    </header>
  );
}
