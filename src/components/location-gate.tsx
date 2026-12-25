"use client";
import { useEffect } from "react";
import { Icon } from "./icons";
import { useApp } from "./providers";

export function LocationGate({ message = "Tell us where to deliver so we can show live stock and prices from your nearest store." }: { message?: string }) {
  const { openPanel } = useApp();
  useEffect(() => openPanel("location"), [openPanel]);
  return (
    <div className="mx-auto my-8 flex max-w-md flex-col items-center gap-3 rounded-panel border border-line bg-white px-8 py-14 text-center shadow-[var(--shadow-card)]">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-mint text-forest">
        <Icon name="map-pin" className="h-6 w-6" />
      </span>
      <h1 className="text-2xl font-extrabold tracking-tight text-ink">Where should we deliver?</h1>
      <p className="text-sm leading-6 text-ink-muted">{message}</p>
      <button
        type="button"
        onClick={() => openPanel("location")}
        className="mt-2 h-12 rounded-xl bg-forest px-6 text-sm font-bold text-white shadow-xs transition hover:bg-deep"
      >
        Choose delivery location
      </button>
    </div>
  );
}
