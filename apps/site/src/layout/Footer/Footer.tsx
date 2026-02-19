import { Twitter, Github, Bird } from "lucide-react";
import { cn } from "@/lib/cn";
import { SOCIAL_LINKS } from "@/lib/constants";

type SocialLinkProps = {
  href: string;
  label: string;
  children: React.ReactNode;
};

function SocialLink({ href, label, children }: SocialLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="flex items-center justify-center w-10 h-10 rounded-full text-app-subtle hover:text-app-ink hover:bg-[rgba(255,255,255,0.04)] transition-colors"
    >
      {children}
    </a>
  );
}

/** Reusable social icons nav — exported for pages that need icons without the full footer. */
export function SocialIcons({ className }: { className?: string }) {
  return (
    <nav
      className={cn("flex items-center justify-center gap-6", className)}
      aria-label="Social links"
    >
      <SocialLink href={SOCIAL_LINKS.twitter} label="Follow us on X">
        <Twitter className="w-[18px] h-[18px]" aria-hidden="true" />
      </SocialLink>
      <SocialLink href={SOCIAL_LINKS.bluesky} label="Follow us on Bluesky">
        <Bird className="w-[18px] h-[18px]" aria-hidden="true" />
      </SocialLink>
      <SocialLink href={SOCIAL_LINKS.github} label="View our GitHub">
        <Github className="w-[18px] h-[18px]" aria-hidden="true" />
      </SocialLink>
    </nav>
  );
}

type FooterProps = {
  /** Optional content rendered above the social icons (e.g. "Process." link). */
  children?: React.ReactNode;
  className?: string;
};

export function Footer({ children, className }: FooterProps) {
  return (
    <footer className={cn("text-center px-8 py-8", className)}>
      {children}
      <SocialIcons className="mb-6" />
      <p className="font-display text-[0.6875rem] tracking-[0.06em] text-app-subtle">
        SLOPISM &middot; 2026
      </p>
    </footer>
  );
}
