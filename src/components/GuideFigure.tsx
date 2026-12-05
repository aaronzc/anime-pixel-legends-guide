import type { ReactNode } from "react";
import { ExternalLink } from "./ExternalLink";

type GuideFigureProps = {
  src: string;
  alt: string;
  width: number;
  height: number;
  caption: ReactNode;
  officialHref?: string;
  creditLabel?: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
};

/**
 * Local static figure for listing / sketch / preview art.
 * Always emits a real <img> with explicit dimensions (no next/image optimizer).
 */
export function GuideFigure({
  src,
  alt,
  width,
  height,
  caption,
  officialHref,
  creditLabel,
  sizes = "(max-width: 768px) 100vw, 560px",
  priority = false,
  className = "",
}: GuideFigureProps) {
  return (
    <figure className={`guide-figure ${className}`.trim()}>
      <div className="guide-figure__frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          sizes={sizes}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding={priority ? "sync" : "async"}
          className="guide-figure__img"
        />
      </div>
      <figcaption className="guide-figure__caption">
        {caption}
        {officialHref && creditLabel ? (
          <>
            {" "}
            <ExternalLink href={officialHref} className="guide-figure__credit">
              {creditLabel}
            </ExternalLink>
          </>
        ) : null}
      </figcaption>
    </figure>
  );
}
