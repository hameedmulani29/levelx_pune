"use client";
import { useEffect, useState } from "react";
import { PRESET_LOCATIONS } from "@/lib/config";
import { Icon } from "./icons";
import { useApp } from "./providers";
import { Sheet } from "./sheet";

interface Address {
  id: number;
  label: string;
  line1: string;
  area: string;
  lat: number;
  lng: number;
}

export function LocationPicker() {
  const { panel, openPanel, setLocation, userEmail, notify } = useApp();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);

  useEffect(() => {
    if (panel !== "location" || !userEmail) return;
    fetch("/api/addresses")
      .then((r) => (r.ok ? r.json() : { addresses: [] }))
      .then((d) => setAddresses(d.addresses ?? []))
      .catch(() => setAddresses([]));
  }, [panel, userEmail]);

  async function choose(input: { lat: number; lng: number; label: string; addressId?: number }) {
    setBusy(true);
    setMessage(null);
    try {
      const { serviceable } = await setLocation(input);
      if (serviceable) {
        notify(`Delivering to ${input.label}`, "success");
        openPanel(null);
      } else {
        setMessage("Sorry, we don't deliver there yet. Try one of the Hyderabad areas below.");
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function useGps() {
    if (!navigator.geolocation) return setMessage("Your browser can't share location. Pick an area below.");
    setBusy(true);
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => choose({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: "Current location" }),
      () => {
        setBusy(false);
        setMessage("Location permission denied. Pick an area below.");
      },
      { timeout: 10000 },
    );
  }

  return (
    <Sheet open={panel === "location"} onClose={() => openPanel(null)} title="Choose delivery location" subtitle="See live inventory & 10-min ETAs">
      <div className="space-y-5 p-4">
        <button
          type="button"
          onClick={useGps}
          disabled={busy}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest text-sm font-bold text-white shadow-xs transition hover:bg-deep disabled:opacity-60"
        >
          <Icon name="map-pin" className="h-4 w-4" />
          <span>{busy ? "Checking serviceability…" : "Use my current location"}</span>
        </button>

        {message && (
          <p role="status" className="rounded-xl border border-warning-200 bg-warning-50 p-3 text-sm font-medium text-warning">
            {message}
          </p>
        )}

        {addresses.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-muted">Saved addresses</h3>
            <ul className="space-y-2">
              {addresses.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => choose({ lat: a.lat, lng: a.lng, label: `${a.label} - ${a.line1}`, addressId: a.id })}
                    className="w-full rounded-xl border border-line bg-white p-3.5 text-left transition hover:border-brand hover:bg-brand-50/40"
                  >
                    <p className="text-sm font-bold text-ink">{a.label}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {a.line1}
                      {a.area ? `, ${a.area}` : ""}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-muted">Popular areas (Hyderabad)</h3>
          <div className="grid grid-cols-2 gap-2">
            {PRESET_LOCATIONS.map((p) => (
              <button
                key={p.label}
                type="button"
                disabled={busy}
                onClick={() => choose({ ...p })}
                className="rounded-xl border border-line bg-white p-3 text-left text-sm font-semibold text-ink transition hover:border-brand hover:bg-brand-50/50"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
