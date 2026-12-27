"use client";
import { useEffect } from "react";
import { Icon } from "./icons";
import { useApp } from "./providers";
import { Button } from "./ui";

export function LocationGate({
  message = "Tell us where to deliver so we can show live stock and prices from your nearest store.",
}: {
  message?: string;
}) {
  const { openPanel } = useApp();
  useEffect(() => openPanel("location"), [openPanel]);
  return (
    <div className="mx-auto my-8 flex max-w-md flex-col items-center gap-3 rounded-panel border border-line bg-surface px-8 py-14 text-center shadow-[var(--shadow-card)]">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-200 bg-mint text-forest" aria-hidden>
        <Icon name="map-pin" className="h-6 w-6" />
      </span>
      <h1 className="text-section-title text-deep">Where should we deliver?</h1>
      <p className="text-supporting max-w-sm text-[14px] leading-6">{message}</p>
      <Button className="mt-2" size="lg" onClick={() => openPanel("location")}>
        <Icon name="map-pin" className="h-4 w-4" />
        Choose delivery location
      </Button>
    </div>
  );
}
