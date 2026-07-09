import { cn } from "@/lib/cn";
import { SOCIAL_LINKS } from "@/lib/constants";
import { withReferal } from "@/lib/links";

type SocialLinkProps = {
  href: string;
  label: string;
  children: React.ReactNode;
};

function SocialLink({ href, label, children }: SocialLinkProps) {
  return (
    <a
      href={withReferal(href)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="flex items-center justify-center w-10 h-10 rounded-full text-app-subtle hover:text-app-ink hover:bg-[rgba(255,255,255,0.04)] transition-colors"
    >
      {children}
    </a>
  );
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function BlueskyIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 568 501" fill="currentColor" className={className} aria-hidden="true">
      <path d="M123.121 33.664C188.241 82.553 258.281 181.68 284 234.873c25.719-53.192 95.759-152.32 160.879-201.21C491.866-1.611 568-28.906 568 57.947c0 17.346-9.945 145.713-15.778 166.555-20.275 72.453-94.155 90.933-159.875 79.748C507.222 323.8 536.444 388.56 473.333 453.32c-119.86 122.992-172.272-30.859-185.702-70.281-2.462-7.227-3.614-10.608-3.631-7.733-.017-2.875-1.169.506-3.631 7.733-13.43 39.422-65.842 193.273-185.702 70.281-63.111-64.76-33.89-129.52 80.986-149.071-65.72 11.185-139.6-7.295-159.875-79.748C10.945 203.659 1 75.291 1 57.946 1-28.906 76.135-1.612 123.121 33.664z" />
    </svg>
  );
}

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 1.27a11 11 0 00-3.48 21.46c.55.09.73-.28.73-.55v-1.84c-3.03.64-3.67-1.46-3.67-1.46-.55-1.29-1.28-1.65-1.28-1.65-.92-.65.1-.65.1-.65 1.1 0 1.73 1.1 1.73 1.1.92 1.65 2.57 1.2 3.21.92a2.16 2.16 0 01.64-1.47c-2.47-.27-5.04-1.19-5.04-5.5 0-1.1.46-2.1 1.2-2.84a3.76 3.76 0 010-2.93s.91-.28 3.11 1.1c1.8-.49 3.7-.49 5.5 0 2.1-1.38 3.02-1.1 3.02-1.1a3.76 3.76 0 010 2.93c.83.74 1.2 1.74 1.2 2.84 0 4.32-2.58 5.23-5.04 5.5.45.37.82.92.82 2.02v3.03c0 .27.18.64.73.55A11 11 0 0012 1.27" />
    </svg>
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
        <XIcon className="w-[18px] h-[18px]" />
      </SocialLink>
      <SocialLink href={SOCIAL_LINKS.bluesky} label="Follow us on Bluesky">
        <BlueskyIcon className="w-[18px] h-[18px]" />
      </SocialLink>
      <SocialLink href={SOCIAL_LINKS.github} label="View our GitHub">
        <GithubIcon className="w-[18px] h-[18px]" />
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
