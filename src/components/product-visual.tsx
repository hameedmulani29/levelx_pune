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
      ? "h-11 w-11 rounded-xl text-xl"
      : size === "hero"
        ? "aspect-square w-full rounded-[1.5rem] text-[7rem] sm:text-[9rem]"
        : "aspect-square w-full rounded-[0.9rem] text-[3.1rem] sm:text-[3.5rem]";

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-line/70 transition duration-200 ${
        showImage ? "bg-[#F5F7F0]" : surface
      } ${sizeClass} ${dimmed ? "opacity-45 grayscale" : ""} ${className}`}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- local verified studio assets served from public/products/
        <img
          src={verifiedSrc!}
          alt={name}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-[var(--ease-standard)] group-hover:scale-[1.04]"
        />
      ) : (
        <span
          className="select-none transition-transform duration-200 ease-[var(--ease-standard)] group-hover:scale-105"
          role="img"
          aria-label={name}
        >
          {displayEmoji}
        </span>
      )}
    </div>
  );
}
