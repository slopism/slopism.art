import Link from "next/link";
import { getArtworkHref, type Artwork } from "@/lib/gallery";

/** Image card for one edition, shared by the landing page and edition pages. */
type ArtworkCardProps = {
  artwork: Artwork;
  eyebrow?: string;
};

export function ArtworkCard({ artwork, eyebrow }: ArtworkCardProps) {
  return (
    <Link href={getArtworkHref(artwork.slug)} className="group block">
      {eyebrow ? (
        <p className="mb-3 font-display text-[0.625rem] tracking-[0.16em] uppercase text-app-subtle">
          {eyebrow}
        </p>
      ) : null}
      <div className="aspect-[16/10] w-full overflow-hidden rounded-xl bg-app-elevated">
        <img
          src={artwork.visual.image}
          alt={`${artwork.title} by ${artwork.artist}`}
          loading="lazy"
          className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </div>
      <div className="mt-3.5">
        <h2 className="font-body text-[1.125rem] font-medium text-app-ink transition-colors group-hover:text-app-accent">
          {artwork.title}
        </h2>
        <p className="mt-1 font-display text-[0.625rem] tracking-[0.12em] uppercase text-app-subtle">
          No. {String(artwork.edition).padStart(2, "0")} &middot; {artwork.artist} &middot; {artwork.year}
        </p>
        <p className="mt-2 font-body text-[0.8125rem] leading-relaxed text-app-muted line-clamp-2">
          {artwork.subtitle}
        </p>
      </div>
    </Link>
  );
}
