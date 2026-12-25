"use client";
import { useState } from "react";
import { getProductSurfaceClass, getVerifiedProductImage, resolveProductEmoji } from "@/lib/product-visuals";

interface ProductVisualProps {
  name: string;
  emoji: string;
  size?: "sm" | "card" | "hero";
  dimmed?: boolean;
  priority?: boolean;
  className?: string;
}

/**
 * Unified product visual component (Phase D1).
 * - Renders verified local photography (`public/products/`) when registered in `VERIFIED_PRODUCT_IMAGES`.
 * - Falls back cleanly on load error or when no verified photo exists, using a product-accurate
 *   icon on a subtle Zuno-palette surface (never random stock photos or fabricated packaging).
 */
export function ProductVisual({
  name,
  emoji,
  size = "card",
  dimmed = false,
  priority = false,
  className = "",
}: ProductVisualProps) {
  const verifiedSrc = getVerifiedProductImage(name);
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(verifiedSrc && !imgFailed);
  const displayEmoji = resolveProductEmoji(name, emoji);
  const surface = getProductSurfaceClass(name);

  const sizeClass =
    size === "sm"
      ? "h-10 w-10 rounded-lg text-xl"
      : size === "hero"
        ? "aspect-square w-full rounded-2xl text-[7rem] sm:text-[9rem]"
        : "aspect-square w-full rounded-xl text-[3.1rem] sm:text-[3.5rem]";

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-line/60 transition duration-150 ${surface} ${sizeClass} ${
        dimmed ? "opacity-45 grayscale" : ""
      } ${className}`}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={verifiedSrc!}
          alt={name}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain p-2 transition-transform duration-150 group-hover:scale-105"
        />
      ) : (
        <span
          className="select-none transition-transform duration-150 group-hover:scale-105"
          role="img"
          aria-label={name}
        >
          {displayEmoji}
        </span>
      )}
    </div>
  );
}
