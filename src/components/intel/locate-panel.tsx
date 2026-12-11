"use client";

import React, { useState } from "react";
import { Crosshair, MapPin, Save, School, Hospital, Bus, ExternalLink } from "lucide-react";
import { useAuth } from "@/lib/auth/auth-provider";
import { ErrorNote } from "@/components/intel/panels";

interface Current { latitude: number | null; longitude: number | null; geoSource: string; geoUpdatedAt: string | null }
interface Found {
  displayName: string; lat: number; lon: number; precision: "address" | "locality"; sourceUrl: string; attribution: string; cached: boolean; retrievedAt: string;
}
interface Place { kind: "school" | "hospital" | "transit"; name: string; distanceM: number }

const SOURCE_TEXT: Record<string, string> = {
  synthetic: "Approximate (synthetic), around the locality centre",
  nominatim: "Located via OpenStreetMap",
  manual: "Set manually",
};
const KIND = { school: { label: "Schools", Icon: School }, hospital: { label: "Hospitals and clinics", Icon: Hospital }, transit: { label: "Bus stops and stations", Icon: Bus } } as const;

/** "Locate on map" for one property: preview what OpenStreetMap finds, save it, then optionally list nearby places. */
export function LocatePanel({ propertyId, current, onSaved }: { propertyId: string; current?: Current | null; onSaved?: () => void }) {
  const { getAccessToken } = useAuth();
  const [cur, setCur] = useState<Current | null>(current ?? null);
  const [found, setFound] = useState<Found | null>(null);
  const [none, setNone] = useState(false);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState<"find" | "save" | "near" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function call(url: string, method = "GET", body?: unknown) {
    const token = getAccessToken();
    const res = await fetch(url, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return res.json();
  }

  async function run(kind: "find" | "save" | "near", fn: () => Promise<void>) {
    setBusy(kind);
    setError(null);
    try { await fn(); } catch (e: any) { setError(e.message || "Network error."); } finally { setBusy(null); }
  }

  const find = () => run("find", async () => {
    setNone(false);
    const j = await call(`/api/geo/geocode?propertyId=${encodeURIComponent(propertyId)}`);
    if (!j.success) return setError(j.error || "The lookup failed.");
    setCur(j.data.current);
    setFound(j.data.result);
    setNone(!j.data.result);
  });
  const save = () => run("save", async () => {
    const j = await call("/api/geo/geocode", "POST", { propertyId });
    if (!j.success) return setError(j.error || "Could not save.");
    setCur({ latitude: j.data.saved.latitude, longitude: j.data.saved.longitude, geoSource: "nominatim", geoUpdatedAt: j.data.saved.geoUpdatedAt });
    setFound(null);
    onSaved?.();
  });
  const near = () => run("near", async () => {
    const j = await call(`/api/geo/nearby?propertyId=${encodeURIComponent(propertyId)}`);
    if (!j.success) return setError(j.error || "The lookup failed.");
    setPlaces(j.data.places);
  });

  const located = cur && cur.geoSource !== "synthetic" && cur.latitude != null;
  const btn = "pi-btn-ghost inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-platinum/80 disabled:opacity-60";

  return (
    <div className="space-y-3 text-xs">
      <p className="text-platinum/60 flex items-start gap-1.5">
        <MapPin className="w-3.5 h-3.5 mt-px flex-shrink-0" />
        <span>
          {cur?.latitude != null ? <>{SOURCE_TEXT[cur.geoSource] ?? cur.geoSource}. <span className="font-mono tabular-nums text-platinum/45">{cur.latitude.toFixed(5)}, {cur.longitude!.toFixed(5)}</span></> : "No location yet."}
        </span>
      </p>

      <div className="flex flex-wrap gap-2">
        <button onClick={find} disabled={busy !== null} className={btn}>
          <Crosshair className="w-3.5 h-3.5" /> {busy === "find" ? "Looking up…" : "Locate on map"}
        </button>
        {located && (
          <button onClick={near} disabled={busy !== null} className={btn}>{busy === "near" ? "Searching…" : "Nearby places (1 km)"}</button>
        )}
      </div>

      {error && <ErrorNote text={error} />}
      {none && <p className="pi-surface p-3 text-platinum/60">OpenStreetMap found nothing for this address. Nothing was changed.</p>}

      {found && (
        <div className="pi-surface p-3 space-y-2">
          <p className="text-platinum/85 leading-relaxed">{found.displayName}</p>
          <p className="font-mono tabular-nums text-platinum/55">{found.lat.toFixed(5)}, {found.lon.toFixed(5)}</p>
          {found.precision === "locality" && <p className="text-amber-300">Only the area was matched, not the exact address, so the pin is approximate.</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={save} disabled={busy !== null} className="pi-btn-primary inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold disabled:opacity-60">
              <Save className="w-3.5 h-3.5" /> {busy === "save" ? "Saving…" : "Save this location"}
            </button>
            <a href={found.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-platinum/55 hover:text-platinum underline underline-offset-2 inline-flex items-center gap-1">
              View on OpenStreetMap <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <p className="text-[11px] text-platinum/40">{found.attribution}{found.cached ? " (from cache)" : ""}</p>
        </div>
      )}

      {places && (
        <div className="pi-surface p-3 space-y-3">
          {(Object.keys(KIND) as (keyof typeof KIND)[]).map((k) => {
            const list = places.filter((p) => p.kind === k);
            const { label, Icon } = KIND[k];
            return (
              <div key={k}>
                <p className="font-bold text-platinum/80 flex items-center gap-1.5"><Icon className="w-3.5 h-3.5" /> {label}</p>
                {list.length ? (
                  <ul className="mt-1 space-y-0.5">
                    {list.map((p, i) => <li key={i} className="flex justify-between gap-3 text-platinum/65"><span className="truncate">{p.name}</span><span className="font-mono tabular-nums text-platinum/45">{p.distanceM} m</span></li>)}
                  </ul>
                ) : <p className="text-platinum/40 mt-1">None mapped within 1 km.</p>}
              </div>
            );
          })}
          <p className="text-[11px] text-platinum/40">Data © OpenStreetMap contributors (ODbL), via the Overpass API. Coverage depends on what volunteers have mapped.</p>
        </div>
      )}
    </div>
  );
}
