"use client";

import React, { use } from "react";
import Link from "next/link";
import { ArrowLeft, Info, Printer } from "lucide-react";
import { RiskBadge } from "@/components/ui/risk-badge";
import {
  ConsistencyList,
  ErrorNote,
  Loading,
  OwnershipList,
  PredictionCards,
  useAuthedGet,
} from "@/components/intel/panels";

const date = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");

const REVIEW_LABEL: Record<string, string> = { unreviewed: "Not reviewed", confirmed: "Confirmed", corrected: "Corrected" };
const VERIFY_LABEL: Record<string, string> = { verified: "Verified", discrepancies: "Discrepancies", insufficient_data: "Not enough data" };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="pi-card p-6 space-y-3 break-inside-avoid-page">
      <h2 className="font-sora text-base font-bold text-platinum">{title}</h2>
      {children}
    </section>
  );
}

const Empty = ({ text }: { text: string }) => <p className="text-xs text-platinum/45">{text}</p>;

export default function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: r, error, loading } = useAuthedGet<any>(`/api/properties/${id}/report`);

  if (loading) return <Loading text="Building the report…" />;
  if (error || !r) return <ErrorNote text={error || "The report could not be built."} />;

  const p = r.property;
  const addr = [p.address?.line1, p.address?.city, p.address?.state].filter(Boolean).join(", ");

  return (
    <div className="pi-report space-y-5 max-w-4xl mx-auto">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link href={`/properties/${id}`} className="inline-flex items-center gap-1.5 text-xs font-bold text-platinum/50 hover:text-platinum">
          <ArrowLeft className="w-4 h-4" /> Back to property
        </Link>
        <button onClick={() => window.print()} className="pi-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold">
          <Printer className="w-4 h-4" /> Print report
        </button>
      </div>

      <header className="space-y-1">
        <p className="text-xs text-platinum/45">PropIntel property intelligence report · Generated {new Date(r.generatedAt).toLocaleString("en-IN")}</p>
        <h1 className="font-sora text-2xl font-extrabold text-platinum tracking-tight">{p.title}</h1>
        <p className="text-xs text-platinum/55">
          {addr || "Address not recorded"} · Survey {p.surveyNumber || "not recorded"}
          {p.areaSqft ? ` · ${Number(p.areaSqft).toLocaleString("en-IN")} sq ft` : ""}
          {p.price ? ` · Listed at ₹${Number(p.price).toLocaleString("en-IN")}` : ""}
        </p>
      </header>

      <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-amber-200 text-xs space-y-2 break-inside-avoid-page">
        <p className="font-bold flex items-center gap-2 text-sm">
          <Info className="w-4 h-4" /> Read this first: what is real and what is sample data
        </p>
        <ul className="list-disc pl-5 space-y-1 leading-relaxed">
          {(r.dataNotes as string[]).map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      </div>

      <Section title="Risk">
        {r.risk ? (
          <>
            <div className="flex items-center gap-3">
              <RiskBadge level={r.risk.riskLevel} score={r.risk.overallScore} size="lg" />
              <span className="text-xs text-platinum/45">
                {r.risk.narrativeSource === "ai" ? "Summary written by AI and checked against the data" : "Rule-based summary"}
              </span>
            </div>
            {r.risk.aiNarrative && <p className="text-xs text-platinum/75 leading-relaxed whitespace-pre-line">{r.risk.aiNarrative}</p>}
            {r.risk.flags?.length > 0 && (
              <ul className="text-xs text-amber-300 space-y-1 list-disc pl-5">
                {r.risk.flags.map((f: any) => (
                  <li key={f.code}>{f.message}</li>
                ))}
              </ul>
            )}
            {r.risk.factors?.length > 0 && (
              <table className="pi-table w-full text-left text-xs">
                <thead>
                  <tr><th>Factor</th><th>Score</th><th>Weight</th><th>Why</th></tr>
                </thead>
                <tbody>
                  {r.risk.factors.map((f: any, i: number) => (
                    <tr key={i}>
                      <td className="font-semibold">{f.name}</td>
                      <td className="font-mono tabular-nums">{f.score}/100</td>
                      <td className="font-mono tabular-nums">{Math.round((f.weight ?? 0) * 100)}%</td>
                      <td>{f.explanation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        ) : (
          <Empty text="No risk score has been calculated yet." />
        )}
      </Section>

      <Section title="Documents">
        {r.documents.length === 0 ? (
          <Empty text="No documents have been uploaded." />
        ) : (
          <table className="pi-table w-full text-left text-xs">
            <thead>
              <tr><th>Document</th><th>Type</th><th>Uploaded</th><th>Check</th><th>Review</th></tr>
            </thead>
            <tbody>
              {r.documents.map((d: any) => (
                <tr key={d.id}>
                  <td className="font-semibold break-all">{d.name}</td>
                  <td>{d.type}</td>
                  <td>{date(d.uploadedAt)}</td>
                  <td>{d.verification ? VERIFY_LABEL[d.verification.overall] ?? d.verification.overall : "Not read yet"}</td>
                  <td>
                    {REVIEW_LABEL[d.reviewStatus] ?? d.reviewStatus}
                    {d.correctedFields?.length > 0 && ` (${d.correctedFields.length} corrected)`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title="Do the documents agree?">
        <ConsistencyList fields={r.consistency.fields} missing={r.consistency.missing} />
      </Section>

      <Section title="Ownership timeline">
        <OwnershipList events={r.ownership} />
      </Section>

      <Section title="Court cases">
        {r.courtCases.length === 0 ? (
          <Empty text="No court cases are linked to this property." />
        ) : (
          <div className="space-y-2">
            {r.courtCases.map((c: any) => (
              <div key={c.id} className="pi-surface p-3 text-xs space-y-0.5">
                <p className="font-bold text-platinum flex flex-wrap items-center gap-2">
                  {c.title}
                  {c.synthetic && (
                    <span className="pi-pill border-amber-500/30 bg-amber-500/10 text-amber-300 text-[10px] px-2 py-0.5">Sample data, not a real case</span>
                  )}
                </p>
                <p className="text-platinum/55">
                  {c.caseNumber} · {c.courtName} · {c.caseStatus} · Filed {date(c.filingDate)}
                  {c.nextHearingDate ? ` · Next hearing ${date(c.nextHearingDate)}` : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Location">
        {r.location?.latitude == null ? (
          <Empty text="This property has no map location yet." />
        ) : (
          <p className="text-xs text-platinum/70">
            {Number(r.location.latitude).toFixed(5)}, {Number(r.location.longitude).toFixed(5)} ·{" "}
            {r.location.source === "nominatim" ? `Looked up in OpenStreetMap${r.location.updatedAt ? ` on ${date(r.location.updatedAt)}` : ""}` : "Approximate (synthetic), not a surveyed position"}
          </p>
        )}
      </Section>

      <Section title="Market comparison">
        {!r.market ? (
          <Empty text="No market comparison: this property has no listed rate or locality in the dataset." />
        ) : (
          <div className="text-xs space-y-1.5">
            <p className="text-amber-300/90">{r.market.caveat}</p>
            <p className="text-platinum/70">
              Median ₹{Math.round(r.market.stats.median).toLocaleString("en-IN")}/sq ft across {r.market.stats.count} comparable listings
              {r.market.anomaly ? ` · statistical check: ${String(r.market.anomaly.label).replace(/_/g, " ")}` : ""}
            </p>
            {r.market.note && <p className="text-platinum/50">{r.market.note}</p>}
            {r.market.mlView && <p className="text-platinum/50">ML price model (separate): {r.market.mlView.note || r.market.mlView.label}</p>}
          </div>
        )}
      </Section>

      <Section title="Official land records">
        <p className="text-xs text-platinum/70">
          Access request required. {r.officialLandRecords?.note}{" "}
          {r.officialLandRecords?.accessUrl && <a className="underline" href={r.officialLandRecords.accessUrl} target="_blank" rel="noreferrer">Official portal</a>}
        </p>
      </Section>

      <Section title="News mentions (generated sample data)">
        {r.news.length === 0 ? (
          <Empty text="No news articles mention this property." />
        ) : (
          <ul className="space-y-2 text-xs">
            {r.news.map((n: any, i: number) => (
              <li key={i} className="pi-surface p-3">
                <p className="font-bold text-platinum">{n.headline}</p>
                <p className="text-platinum/45">{date(n.publishedAt)}{n.sentiment ? ` · ${n.sentiment}` : ""}</p>
                {n.excerpt && <p className="text-platinum/65 mt-1">{n.excerpt}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Possible duplicates and conflicts">
        {r.matches.length === 0 ? (
          <Empty text="No similar or conflicting properties were found." />
        ) : (
          <ul className="space-y-2 text-xs">
            {r.matches.map((m: any) => (
              <li key={m.id} className="pi-surface p-3 flex justify-between gap-3">
                <span className="font-bold text-platinum">{m.other?.title}</span>
                <span className="text-platinum/55">{m.overallScore}% · {String(m.matchType).replace(/_/g, " ")} · {m.status}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Model predictions">
        {r.predictions.length === 0 ? <Empty text="No model predictions have been made for this property." /> : <PredictionCards predictions={r.predictions} />}
      </Section>
    </div>
  );
}
