// src/modules/ml/ml.service.ts
//
// Reads the trained-model metrics written by ml/train.py, lists stored predictions,
// and runs ml/predict.py for one property.

import { execFile } from "child_process";
import { existsSync } from "fs";
import { readFile } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/db/client";

export const MODEL_KINDS = ["price_tier", "rule_surrogate"] as const;
const PREDICT_TIMEOUT_MS = 60_000;

/** A model whose metrics.json is missing is left out; an unreadable one gets { error }. */
export async function readModelMetrics(): Promise<Record<string, unknown>> {
  const models: Record<string, unknown> = {};
  for (const kind of MODEL_KINDS) {
    let text: string;
    try {
      text = await readFile(path.join(process.cwd(), "ml", "artifacts", kind, "metrics.json"), "utf-8");
    } catch (err: any) {
      if (err?.code === "ENOENT") continue;
      models[kind] = { error: `Could not read metrics for ${kind}: ${err?.message || err}` };
      continue;
    }
    try {
      models[kind] = JSON.parse(text);
    } catch {
      models[kind] = { error: `metrics.json for ${kind} is not valid JSON` };
    }
  }
  return models;
}

/** EDA summary of the price-tier data (ml/artifacts/price_tier/eda.json); null if it has not been generated. */
export async function readEda(): Promise<unknown | null> {
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), "ml", "artifacts", "price_tier", "eda.json"), "utf-8"));
  } catch {
    return null;
  }
}

const parse = (s: string | null | undefined, fallback: unknown) => {
  try {
    return JSON.parse(s || "");
  } catch {
    return fallback;
  }
};

export async function listPredictions(tenantId: string, propertyId: string) {
  const rows = await prisma.mlPrediction.findMany({
    where: { propertyId, tenantId, property: { tenantId, deletedAt: null } },
    orderBy: { modelKind: "asc" },
  });
  return rows.map((r: any) => ({
    ...r,
    probabilities: parse(r.probabilities, {}),
    explanation: parse(r.explanation, []),
    features: parse(r.features, {}),
  }));
}

export class PredictError extends Error {}

/** Turns an execFile failure into a message a person can act on. */
export function describePredictFailure(err: any, stdout = "", stderr = ""): string {
  if (err?.code === "ENOENT") return "Python was not found. Install Python 3 or set the PYTHON environment variable, then run `npm run ml:install`.";
  if (err?.killed || err?.signal === "SIGTERM") return "The prediction script timed out after 60 seconds.";
  for (const text of [stderr, stdout]) {
    const msg = parse(text.trim().split("\n").pop(), null)?.error;
    if (typeof msg === "string" && msg) return msg;
  }
  return `The prediction script failed${stderr.trim() ? `: ${stderr.trim().slice(-300)}` : "."}`;
}

/** Runs `python ml/predict.py --property <id>`; throws PredictError (readable message) on any failure. */
export function runPredict(propertyId: string): Promise<void> {
  const script = path.join(process.cwd(), "ml", "predict.py");
  if (!existsSync(script)) return Promise.reject(new PredictError("ML scripts are not installed (ml/predict.py is missing)."));

  return new Promise((resolve, reject) => {
    execFile(process.env.PYTHON || "python", [script, "--property", propertyId], { timeout: PREDICT_TIMEOUT_MS, cwd: process.cwd() }, (err, stdout, stderr) => {
      if (err) return reject(new PredictError(describePredictFailure(err, String(stdout), String(stderr))));
      const out = parse(String(stdout).trim(), null);
      if (!out || !Array.isArray(out.predictions)) return reject(new PredictError("The prediction script returned no predictions."));
      resolve();
    });
  });
}
