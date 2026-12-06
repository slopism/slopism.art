"use client";

import { useEffect, useState } from "react";
import type { Artwork } from "@/lib/gallery";
import { trackEvent } from "@/lib/analytics";
import { withReferal } from "@/lib/links";

const SITE_URL = "https://slopism.art";

type CuratorNoteProps = {
  artwork: Artwork;
  headingLevel?: "h1" | "h2";
  /** "side" sits below the TV on mobile/tablet and beside it on desktop; "corner" collapses to a pill on mobile over fullscreen works. */
  placement?: "corner" | "side";
};

export function CuratorNote({
  artwork,
  headingLevel = "h2",
  placement = "corner",
}: CuratorNoteProps) {
  const isCorner = placement === "corner";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [shareState, setShareState] = useState<"idle" | "copied">("idle");

  // Release mobile overlay automatically if the viewport crosses into desktop
  useEffect(() => {
    if (!isCorner) return;
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [isCorner]);

  // Lock background scroll only while the mobile overlay sheet is open
  useEffect(() => {
    if (!isCorner || !mobileOpen) return;
    if (!window.matchMedia("(max-width: 767px)").matches) return;

    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    return () => {
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [isCorner, mobileOpen]);

  const handleShare = async () => {
    const shareUrl = `${SITE_URL}/gallery/${artwork.slug}/`;
    const shareData = {
      title: `${artwork.title} | SLOPISM`,
      text: artwork.subtitle,
      url: shareUrl,
    };

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share(shareData);
        trackEvent("share_artwork", { artwork: artwork.slug, method: "native" });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareState("copied");
      trackEvent("share_artwork", { artwork: artwork.slug, method: "copy" });
      window.setTimeout(() => setShareState("idle"), 1800);
    } catch {
      setShareState("idle");
    }
  };

  const TitleTag = headingLevel;
  const extraParagraphs = artwork.curatorNote.slice(1);
  const hasMore = extraParagraphs.length > 0 || artwork.highlights.length > 0 || artwork.tools.length > 0;

  return (
    <>
      {/* Mobile-only collapsed trigger pill (corner fullscreen stages only) */}
      {isCorner && !mobileOpen ? (
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label={`Open curator note for ${artwork.title}`}
          className={[
            "md:hidden pointer-events-auto cursor-pointer rounded-full border border-app-border bg-app-bg/90 px-4 py-2 backdrop-blur-sm",
            "inline-flex items-center justify-center",
            "font-display font-bold text-[0.625rem] tracking-[0.16em] uppercase text-app-accent",
            "transition-colors hover:border-app-accent-dim hover:text-app-ink",
          ].join(" ")}
        >
          Curator&apos;s Note
        </button>
      ) : null}

      {/* Mobile-only dark backdrop while sheet is open (corner fullscreen stages only) */}
      {isCorner && mobileOpen ? (
        <button
          type="button"
          aria-label="Close curator note overlay"
          onClick={() => setMobileOpen(false)}
          className="md:hidden fixed inset-0 z-30 touch-none bg-app-bg/75 backdrop-blur-[2px]"
        />
      ) : null}

      {/* Curator's Note card */}
      <div
        className={[
          "pointer-events-auto rounded-2xl border border-app-border px-4 py-4 sm:px-5 sm:py-5 backdrop-blur-md",
          isCorner
            ? [
                "bg-app-bg/95 md:bg-app-bg/78",
                mobileOpen
                  ? "block fixed inset-x-3 top-[4.25rem] z-40 max-h-[calc(100svh-4.75rem)] overflow-y-auto overscroll-contain"
                  : "hidden",
                "md:block md:static md:inset-auto md:top-auto md:z-auto md:w-full md:max-w-[30rem] md:max-h-[calc(100svh-8rem)] md:overflow-y-auto",
              ].join(" ")
            : "block w-full bg-app-bg/78 lg:max-h-[calc(100svh-9.5rem)] lg:overflow-y-auto",
        ].join(" ")}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-display font-bold text-[0.625rem] tracking-[0.16em] uppercase text-app-accent md:text-[0.6875rem]">
              {`No. ${String(artwork.edition).padStart(2, "0")} · Curator's Note`}
            </p>
            <TitleTag className="mt-1.5 font-body text-[1.25rem] font-medium leading-tight text-app-ink md:text-[1.375rem]">
              {artwork.title}
            </TitleTag>
            <p className="mt-1 font-display text-[0.5625rem] tracking-[0.16em] uppercase text-app-subtle md:text-[0.625rem]">
              {artwork.artistUrl ? (
                <a
                  href={withReferal(artwork.artistUrl)}
                  target="_blank"
                  rel="noopener"
                  onClick={() => trackEvent("click_artist", { artwork: artwork.slug })}
                  className="transition-colors hover:text-app-ink"
                >
                  {artwork.artist}
                </a>
              ) : (
                artwork.artist
              )}{" "}
              &middot; {artwork.year}
            </p>
          </div>

          {isCorner ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="md:hidden shrink-0 cursor-pointer rounded-full border border-app-border px-2.5 py-1 font-display text-[0.5625rem] tracking-[0.14em] uppercase text-app-muted transition-colors hover:border-app-accent-dim hover:text-app-ink"
            >
              close
            </button>
          ) : null}
        </div>

        <p className="mt-3 font-body text-[0.9375rem] leading-snug text-app-ink/95 md:mt-3.5 md:text-[1rem]">
          {artwork.subtitle}
        </p>

        <p className="mt-2.5 font-body text-[0.8125rem] leading-relaxed text-app-muted md:mt-3 md:text-[0.875rem]">
          {artwork.curatorNote[0]}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <a
            href={withReferal(artwork.externalUrl)}
            target="_blank"
            rel="noopener"
            onClick={() =>
              trackEvent("enter_work", {
                artwork: artwork.slug,
                url: artwork.externalUrl,
              })
            }
            className="inline-flex cursor-pointer items-center rounded-full border border-app-accent/45 bg-app-accent/10 px-3.5 py-1.5 font-display text-[0.5625rem] font-bold tracking-[0.14em] uppercase text-app-accent transition-colors hover:border-app-accent hover:text-app-ink md:text-[0.625rem]"
          >
            Enter work &#x2197;
          </a>

          {hasMore ? (
            <button
              type="button"
              onClick={() => {
                setExpanded((prev) => {
                  const next = !prev;
                  trackEvent("toggle_curator_note", {
                    artwork: artwork.slug,
                    action: next ? "expand" : "collapse",
                  });
                  return next;
                });
              }}
              aria-expanded={expanded}
              className="inline-flex cursor-pointer items-center rounded-full border border-app-border px-3 py-1.5 font-display text-[0.5625rem] tracking-[0.14em] uppercase text-app-accent transition-colors hover:border-app-accent-dim hover:text-app-ink md:text-[0.625rem]"
            >
              {expanded ? "Read less" : "Read more"}
            </button>
          ) : null}

          <button
            type="button"
            onClick={handleShare}
            aria-label={`Share ${artwork.title}`}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-app-border px-3 py-1.5 font-display text-[0.5625rem] tracking-[0.14em] uppercase text-app-muted transition-colors hover:border-app-accent-dim hover:text-app-ink md:text-[0.625rem]"
          >
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="h-3 w-3"
            >
              <path d="M8 10.5V2.5" />
              <path d="M4.75 5.75L8 2.5l3.25 3.25" />
              <path d="M3 9.5v3a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-3" />
            </svg>
            <span>{shareState === "copied" ? "Copied" : "Share"}</span>
          </button>
        </div>

        {hasMore ? (
          <div
            className={[
              "grid overflow-hidden transition-[grid-template-rows,opacity,margin-top] duration-300 ease-out",
              expanded ? "mt-4 grid-rows-[1fr] opacity-100" : "mt-0 grid-rows-[0fr] opacity-0",
            ].join(" ")}
          >
            <div className="min-h-0 overflow-hidden border-t border-app-border/70 pt-3">
              {extraParagraphs.map((paragraph, index) => (
                <p
                  key={index}
                  className="mt-2 first:mt-0 font-body text-[0.75rem] leading-relaxed text-app-muted md:text-[0.8125rem]"
                >
                  {paragraph}
                </p>
              ))}
              {artwork.highlights.length > 0 ? (
                <ul className="mt-3 space-y-1.5">
                  {artwork.highlights.map((item, index) => (
                    <li
                      key={index}
                      className="font-body text-[0.75rem] leading-relaxed text-app-subtle md:text-[0.8125rem]"
                    >
                      &middot; {item}
                    </li>
                  ))}
                </ul>
              ) : null}
              {artwork.tools.length > 0 ? (
                <p className="mt-3 font-display text-[0.5625rem] tracking-[0.12em] uppercase text-app-subtle md:text-[0.625rem]">
                  {artwork.medium} &middot; {artwork.tools.join(" / ")}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
