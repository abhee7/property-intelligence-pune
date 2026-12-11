"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Landmark, ExternalLink, AlertTriangle, ScanText, UserCheck, ArrowLeft } from "lucide-react";
import { ErrorNote, Loading, useAuthedGet } from "@/components/intel/panels";

type Source = "ocr" | "reviewer";
interface Sourced<T> { value: T; source: Source }
interface Summary { documents: number; reviewed: number; discrepancies: number; missing: string[] }
interface Overview { properties: { id: string; title: string; surveyNumber: string | null; address: { city: string; district: string }; summary: Summary }[] }
interface LandDoc {
  id: string; name: string; kind: string; reviewStatus: string;
  surveyNumber?: Sourced<string>; village?: Sourced<string>; taluka?: Sourced<string>; district?: Sourced<string>;
  areaSqft?: Sourced<number>; holders?: Sourced<string[]>; khateNumbers?: Sourced<string[]>;
  verification: { overall: string; problems: { label: string; status: string; extracted: string | number | null; recorded: string | number | null }[] } | null;
}
interface Detail {
  property: { id: string; title: string; surveyNumber: string | null };
  documents: LandDoc[];
  consistency: { field: string; agree: boolean; values: { documentId: string; documentName: string; value: string | number; corrected: boolean }[] }[];
  missing: string[];
  officialRecords: { state: string; note: string; accessUrl: string };
}

const FIELD_LABEL: Record<string, string> = { surveyNumber: "Survey number", ownerName: "Holder names", village: "Village", areaSqft: "Area (sq ft)" };

function Badge({ source }: { source: Source }) {
  return source === "reviewer" ? (
    <span className="pi-pill text-[10px] px-2 py-0.5 border-emerald-500/30 bg-emerald-500/12 text-emerald-400 inline-flex items-center gap-1 whitespace-nowrap">
      <UserCheck className="w-3 h-3" /> Confirmed by reviewer
    </span>
  ) : (
    <span className="pi-pill text-[10px] px-2 py-0.5 border-amber-500/30 bg-amber-500/12 text-amber-300 inline-flex items-center gap-1 whitespace-nowrap">
      <ScanText className="w-3 h-3" /> Extracted by OCR, unverified
    </span>
  );
}

function Field({ label, f }: { label: string; f?: Sourced<string | number | string[]> }) {
  if (!f) return null;
  const text = Array.isArray(f.value) ? f.value.join(", ") : typeof f.value === "number" ? f.value.toLocaleString() : f.value;
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2 border-t border-white/[0.06] first:border-t-0">
      <dt className="text-xs text-platinum/45 w-full">{label}</dt>
      <dd className="text-sm text-platinum break-words flex-1 min-w-[8rem]">{text}</dd>
      <Badge source={f.source} />
    </div>
  );
}

function DocCard({ d }: { d: LandDoc }) {
  const problems = d.verification?.problems ?? [];
  return (
    <li className="pi-card p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-bold text-platinum">{d.kind}</h3>
        <span className="text-xs text-platinum/45 break-all">{d.name}</span>
      </div>
      <dl>
        <Field label="Survey / gat number" f={d.surveyNumber} />
        <Field label="Village" f={d.village} />
        <Field label="Taluka" f={d.taluka} />
        <Field label="District" f={d.district} />
        <Field label="Area (sq ft)" f={d.areaSqft} />
        <Field label="Holders" f={d.holders} />
        <Field label="Khate numbers" f={d.khateNumbers} />
      </dl>
      {problems.length > 0 && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 space-y-1">
          <p className="font-bold flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> Differs from the property record</p>
          {problems.map((p) => (
            <p key={p.label}>{p.label}: document says {String(p.extracted ?? "nothing")}, record says {String(p.recorded ?? "nothing")}</p>
          ))}
        </div>
      )}
    </li>
  );
}

function OfficialPanel({ note, url }: { note: string; url: string }) {
  const links = [
    ["Mahabhulekh (free view of 7/12, 8A, property card)", url],
    ["Digital Satbara (signed copy, paid per document)", "https://digitalsatbara.mahabhumi.gov.in/"],
    ["Mahabhumi home", "https://mahabhumi.gov.in/"],
  ];
  return (
    <section className="pi-card p-5 space-y-3">
      <h2 className="font-sora text-sm font-bold text-platinum">Official records: not connected</h2>
      <p className="text-xs text-platinum/60 leading-relaxed max-w-prose">{note}</p>
      <p className="text-xs text-platinum/60 leading-relaxed max-w-prose">
        Mahabhumi offers no public API. Its portals serve 7/12, 8A, property card, mutation and map services to people, behind a captcha,
        an OTP login or a paid wallet, and PropIntel does not work around any of that. To get a trustworthy copy, download a digitally
        signed 7/12 yourself from the official portal and upload it on the Document verification page. It will still be read by OCR here, so
        its fields stay marked unverified until a reviewer confirms them.
      </p>
      <ul className="text-xs space-y-1">
        {links.map(([label, href]) => (
          <li key={href}>
            <a href={href} target="_blank" rel="noopener noreferrer" className="text-platinum/70 hover:text-platinum underline underline-offset-2 inline-flex items-center gap-1">
              {label} <ExternalLink className="w-3 h-3" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DetailView({ id, onBack }: { id: string; onBack: () => void }) {
  const { data, error, loading } = useAuthedGet<Detail>(`/api/properties/${id}/land-records`);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button onClick={onBack} className="text-xs text-platinum/60 hover:text-platinum inline-flex items-center gap-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60">
          <ArrowLeft className="w-3.5 h-3.5" /> All properties
        </button>
        <Link href="/document-verification" className="pi-pill border-white/20 bg-white/[0.06] hover:bg-white/[0.1] text-platinum text-xs px-4 py-2">
          Open document review
        </Link>
      </div>
      {loading ? <Loading text="Loading land facts…" /> : error ? <ErrorNote text={error} /> : data && (
        <>
          <h2 className="font-sora text-lg font-bold text-platinum">{data.property.title}</h2>
          {data.missing.length > 0 && (
            <p className="text-xs text-amber-300">Not uploaded yet: {data.missing.join(", ")}.</p>
          )}
          {data.documents.length === 0 ? (
            <div className="pi-card p-8 text-center text-xs text-platinum/50">No 7/12, 8A, property card or mutation documents are uploaded for this property.</div>
          ) : (
            <ul className="grid gap-4 lg:grid-cols-2">{data.documents.map((d) => <DocCard key={d.id} d={d} />)}</ul>
          )}
          {data.consistency.length > 0 && (
            <section className="pi-card p-5 space-y-3">
              <h2 className="font-sora text-sm font-bold text-platinum">Across documents</h2>
              {data.consistency.map((c) => (
                <div key={c.field} className={`rounded-xl border p-3 text-xs space-y-1 ${c.agree ? "border-white/10 text-platinum/70" : "border-rose-500/30 bg-rose-500/10 text-rose-300"}`}>
                  <p className="font-bold">{FIELD_LABEL[c.field] ?? c.field}: {c.agree ? "documents agree" : "documents disagree"}</p>
                  {c.values.map((v) => (
                    <p key={v.documentId} className="break-words">{v.documentName}: {String(v.value)}{v.corrected ? " (reviewer-corrected)" : ""}</p>
                  ))}
                </div>
              ))}
            </section>
          )}
          <OfficialPanel note={data.officialRecords.note} url={data.officialRecords.accessUrl} />
        </>
      )}
    </div>
  );
}

export default function LandRecordsPage() {
  const { data, error, loading } = useAuthedGet<Overview>("/api/land-records");
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-sora text-2xl font-extrabold text-platinum tracking-tight flex items-center gap-2.5">
          <span className="pi-icon-tile w-9 h-9 text-platinum/80"><Landmark className="w-5 h-5" /></span>
          Land Record Intelligence
        </h1>
        <p className="text-xs text-platinum/45 mt-1 max-w-prose">
          Land facts read from the 7/12, 8A, property card and mutation documents uploaded for each property. Nothing here has been checked against an official record.
        </p>
      </div>

      {selected ? (
        <DetailView id={selected} onBack={() => setSelected(null)} />
      ) : loading ? (
        <Loading text="Loading land records…" />
      ) : error ? (
        <ErrorNote text={error} />
      ) : !data?.properties.length ? (
        <div className="space-y-6">
          <div className="pi-card p-8 text-center text-xs text-platinum/50">No land documents are uploaded yet. Upload a 7/12 on the Document verification page.</div>
          <OfficialPanel note="Mahabhumi has no public API. Land facts come only from documents uploaded here." url="https://bhulekh.mahabhumi.gov.in/" />
        </div>
      ) : (
        <>
          <div className="pi-card overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-platinum/45">
                  <th className="p-3 font-medium">Property</th>
                  <th className="p-3 font-medium">Survey no.</th>
                  <th className="p-3 font-medium text-right">Documents</th>
                  <th className="p-3 font-medium text-right">Reviewed</th>
                  <th className="p-3 font-medium text-right">Discrepancies</th>
                  <th className="p-3 font-medium">Missing</th>
                </tr>
              </thead>
              <tbody>
                {data.properties.map((p) => (
                  <tr key={p.id} className="border-t border-white/[0.06] hover:bg-white/[0.03]">
                    <td className="p-3">
                      <button onClick={() => setSelected(p.id)} className="text-platinum font-bold text-left underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60">
                        {p.title}
                      </button>
                      <p className="text-platinum/40">{p.address.city}, {p.address.district}</p>
                    </td>
                    <td className="p-3 text-platinum/80 font-mono tabular-nums">{p.surveyNumber ?? "-"}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{p.summary.documents}</td>
                    <td className="p-3 text-right font-mono tabular-nums">{p.summary.reviewed}/{p.summary.documents}</td>
                    <td className={`p-3 text-right font-mono tabular-nums ${p.summary.discrepancies ? "text-rose-300 font-bold" : "text-platinum/50"}`}>{p.summary.discrepancies}</td>
                    <td className="p-3 text-platinum/60">{p.summary.missing.join(", ") || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <OfficialPanel note="Mahabhumi has no public API. Land facts come only from documents uploaded here." url="https://bhulekh.mahabhumi.gov.in/" />
        </>
      )}
    </div>
  );
}
