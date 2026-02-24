import Link from "next/link";
import { cn } from "@/lib/cn";

type HeaderProps = {
  /** Content for the right slot. Defaults to "← Back" link. */
  children?: React.ReactNode;
  showBack?: boolean;
  className?: string;
};

export function Header({ className, children, showBack = true }: HeaderProps) {
  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50",
        "flex items-center justify-between px-8 py-5",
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
      <div className="flex items-center gap-3">
        {children ?? (
          showBack ? (
            <Link
              href="/"
              className="font-body text-[0.8125rem] text-app-subtle hover:text-app-muted transition-colors"
            >
              &larr; Back
            </Link>
          ) : null
        )}
      </div>
    </header>
  );
}
