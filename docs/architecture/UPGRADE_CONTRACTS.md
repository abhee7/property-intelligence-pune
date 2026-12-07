# Upgrade contracts (ML, document review, ownership, reports)

Shared interfaces for the upgrade. Every module builds to these; a change to one is agreed here first.

## Conventions (already in the codebase, keep them)

- API envelope: `{ success: boolean, data: T | null, error: string | null }` via `apiSuccess` / `apiError` in `src/lib/auth/middleware.ts`.
- Auth: `authenticate(request)` for reads; `authenticate(request, { requiredPermission: { resource: "properties", action: "update" } })` for writes. Every query is scoped by `auth.tenantId`.
- Audit: write an `AuditLog` row for every state-changing action (`action`, `resourceType`, `resourceId`, `metadata` JSON).
- Database: Prisma + SQLite, schema changes with `npx prisma db push` (the project has no migrations folder).
- Honesty: generated data is labelled synthetic; no fabricated metrics; extracted data is never shown as verified.

## Database (already applied)

`Document` gains: `correctedData` (JSON of only the fields a reviewer changed), `reviewStatus` (`unreviewed` | `confirmed` | `corrected`), `reviewedBy`, `reviewedAt`. `extractedData` is never overwritten by a reviewer.

`MlPrediction` — one row per property per `modelKind`:

| field | meaning |
|---|---|
| `modelKind` | `price_tier` (real Kaggle prices) or `rule_surrogate` (copies the rule engine; demonstration only) |
| `modelName` | `logistic_regression` \| `random_forest` \| `xgboost` (the selected model) |
| `modelVersion` | e.g. `price_tier-2026-12-07` |
| `label` | predicted class |
| `probabilities` | JSON `{ label: p }` |
| `explanation` | JSON `[{ feature, value, shap }]`, largest abs(shap) first, at most 8 |
| `features` | JSON of the inputs used |
| `note` | free text, e.g. price-anomaly verdict |

## ML artifacts (written by `ml/train.py`)

```
ml/artifacts/<kind>/metrics.json     # kind = price_tier | rule_surrogate
ml/artifacts/<kind>/model.joblib     # selected model + preprocessing pipeline
```

`metrics.json`:

```json
{
  "kind": "price_tier",
  "labelSource": "real" | "rule_engine",
  "description": "one sentence on what the label is",
  "classes": ["low", "fair", "high"],
  "split": { "train": 0, "validation": 0, "test": 0, "method": "stratified 60/20/20, seed 42" },
  "features": ["..."],
  "models": [
    { "name": "logistic_regression", "validation": { "accuracy": 0, "precisionMacro": 0, "recallMacro": 0, "f1Macro": 0, "rocAucOvr": 0 },
      "test": { "...same keys": 0 }, "confusionMatrix": { "labels": [], "matrix": [[0]] } }
  ],
  "selected": "xgboost",
  "selectionReason": "highest validation macro-F1",
  "globalShap": [{ "feature": "...", "meanAbsShap": 0 }],
  "classBalance": { "low": 0 },
  "imbalanceHandling": "...",
  "trainedAt": "ISO",
  "version": "price_tier-YYYY-MM-DD",
  "caveats": ["..."]
}
```

Confusion matrices are for the **test** split. Selection uses **validation** only.

## Prediction script contract

```
python ml/predict.py --all                      # score every property, upsert MlPrediction rows
python ml/predict.py --property <propertyId>    # score one; prints JSON {"predictions":[...]} on stdout
```

Exit code 0 on success; on error exit 1 and print `{"error": "..."}`. Reads `DATABASE_URL`-style path `prisma/dev.db` (override with `--db`).

## API endpoints

| method | path | owner | returns |
|---|---|---|---|
| GET | `/api/ml/models` | backend | `{ models: { price_tier?: metrics.json, rule_surrogate?: metrics.json } }` (missing kind = not trained yet) |
| GET | `/api/properties/:id/prediction` | backend | `{ predictions: MlPrediction[] (JSON fields parsed) }` |
| POST | `/api/properties/:id/prediction` | backend | runs `predict.py --property`; 503 with a clear message if Python or the model is unavailable |
| GET | `/api/properties/:id/ownership` | backend | `{ events: OwnershipEvent[] }` (below) |
| GET | `/api/properties/:id/report` | backend | everything for the Property Intelligence Report (below) |
| PATCH | `/api/documents/:id` | documents | body `{ corrections?: {field: value}, confirm?: true }` → saves review, re-runs verification on effective fields |
| GET | `/api/properties/:id/document-consistency` | documents | `{ fields: ConsistencyField[], missing: string[] }` |

`OwnershipEvent`: `{ date: string | null, kind: "record_owner" | "sale_deed" | "seven_twelve" | "ownership_conflict", from?: string, to?: string, names?: string[], source: string, sourceId?: string, verified: boolean }` — built only from data that exists (owner on record, document extractions, conflict matches). Never invented.

`ConsistencyField`: `{ field: "surveyNumber" | "ownerName" | "village" | "areaSqft", values: [{ documentId, documentName, value, corrected: boolean }], agree: boolean }`.

Report payload: `{ generatedAt, property, risk (score, level, factors, flags, narrative), documents (with verification + review status), consistency, ownership, courtCases, news, matches, predictions, dataNotes: string[] }`. `dataNotes` says plainly which parts are synthetic.

## File ownership during the upgrade

| area | owner |
|---|---|
| `prisma/schema.prisma` | architect only |
| `ml/**`, `requirements` for Python | ML engineer |
| `src/modules/documents/**`, `src/app/api/documents/**`, `src/app/api/properties/[id]/document-consistency/**`, tests under `__tests__/unit/documents/**` | document engineer |
| `src/app/api/ml/**`, `src/app/api/properties/[id]/{prediction,ownership,report}/**`, `src/modules/{ml,ownership,reports}/**`, `src/modules/risk/**`, `package.json` scripts | backend engineer |
| `src/app/(dashboard)/**`, `src/components/**` | frontend engineer (after the others) |
