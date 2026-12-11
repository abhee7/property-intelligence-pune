# PropIntel upgrade report: ML, document review, ownership and reports

Date: 7 December 2026. Shared contracts for this work are in [UPGRADE_CONTRACTS.md](UPGRADE_CONTRACTS.md).

## 1. Work split

The upgrade was split into four roles. Each role owned its own files, so no two roles edited the same file.

| Role | Tasks | Files |
|---|---|---|
| AI/ML engineer | Train and evaluate the price-tier and rule-surrogate models, store predictions | `ml/**` |
| Document intelligence engineer | Human review and correction of extracted fields, cross-document consistency, OCR name fixes | `src/modules/documents/**`, `src/app/api/documents/[id]/route.ts`, `src/app/api/properties/[id]/document-consistency/` |
| Backend/DB engineer | Prediction, ownership and report APIs; the price model as info-only risk evidence | `src/modules/{ml,ownership,reports}/`, `src/modules/risk/`, `src/app/api/ml/`, `src/app/api/properties/[id]/{prediction,ownership,report}/` |
| Frontend/analytics engineer | ML models page, property page panels, review panel, printable report | `src/app/(dashboard)/ml-models/`, `src/app/(dashboard)/properties/[id]/**`, `src/app/(dashboard)/document-verification/page.tsx`, `src/components/intel/panels.tsx`, `src/components/shared/app-sidebar.tsx`, `src/app/globals.css` |

The schema, the shared contracts and the final integration were done centrally.

## 2. Features

- **Price-tier model.** Predicts whether a listing's asking rate per sq ft is low, fair or high, from its attributes (price is not an input). Trained on real Kaggle Pune listings.
- **Rule-surrogate model.** A demonstration that learns to copy the rule-based risk engine. Its labels come from the rules, so it says nothing about real-world risk, and every screen that shows it says so.
- **Explanations.** Each prediction stores its top SHAP factors. The models page shows global SHAP importance.
- **No in-sample scoring.** Listings in the training split are scored by 5-fold out-of-fold models. Each prediction records whether it was `out_of_fold`, `held_out` or `new_property`.
- **Price model in the risk view.** It shows as an evidence line in the Ownership factor marked "info only, no score impact". It never changes a score.
- **Document review.** A reviewer can correct extracted fields or confirm a document. Corrections are stored apart from the machine reading. Verification is re-run on the corrected values, and every review is audit-logged.
- **Document consistency.** Compares survey number, owner, village and area across a property's documents, and lists missing mandatory documents.
- **Ownership timeline.** Built from documents and the owner on record, with a verified/unverified mark on each event.
- **Property Intelligence Report.** A printable page that opens with a box saying which parts are real and which are generated sample data, and tags sample court cases.

## 3. Model results (from `ml/artifacts/*/metrics.json`)

**Price tier** (real labels). 930 raw rows, 820 used (3 duplicates removed, 107 without a usable rate). Split is stratified 60/20/20 with seed 42: 492 / 164 / 164. Tier thresholds come from the train split only: low ≤ ₹8,574/sq ft, fair ≤ ₹11,822, high above that.

| Model | Val accuracy | Val macro-F1 | Val AUC | Test accuracy | Test macro-F1 | Test AUC |
|---|---|---|---|---|---|---|
| Logistic regression | 0.451 | 0.442 | 0.678 | 0.500 | 0.499 | 0.712 |
| Random forest | 0.470 | 0.460 | 0.662 | 0.561 | 0.559 | 0.713 |
| **XGBoost (selected)** | 0.500 | 0.499 | 0.676 | 0.512 | 0.514 | 0.701 |

- **Selection.** XGBoost was picked on validation macro-F1; the test split was not used to choose. Random forest scored higher on test, which is normal noise with 164 test rows.
- **Test confusion matrix for XGBoost** (rows are actual low/fair/high): [[29, 17, 9], [15, 27, 13], [9, 17, 28]].
- **Top SHAP features:** carpet area, total floors, locality.
- **What it means:** about 51% accuracy on three balanced classes, where chance is 33%. The model is useful as a hint, not as a valuation.

**Rule surrogate** (labels come from the rule engine). 956 properties, split 573 / 191 / 192. Class counts: MINIMAL 20, LOW 31, MODERATE 863, HIGH 35, CRITICAL 7. Figures below are from the retrain on 7 December 2026, after the risk labels in the database had changed.

| Model | Val accuracy | Val macro-F1 | Test accuracy | Test macro-F1 |
|---|---|---|---|---|
| **Logistic regression (selected)** | 0.990 | 0.946 | 0.990 | 0.775 |
| Random forest | 0.984 | 0.930 | 0.990 | 0.775 |
| XGBoost | 0.984 | 0.930 | 0.990 | 0.775 |

Near-perfect scores are expected, because the features are the signals the rules read. These scores are not evidence of predictive power.

**Stored predictions.**
- **price_tier:** 930 rows, of which 493 are out-of-fold, 327 held-out and 110 new properties.
- **rule_surrogate:** 956 rows.
- **Not scored by the price model:** 26 properties, which are 14 synthetic relistings and 12 land plots.

Using out-of-fold scoring changed how many listings are called "in line" with their price: 683 → 458. The in-sample notes had overstated agreement.

## 4. API endpoints

All responses use the `{ success, data, error }` envelope and need a signed-in user. Writes need the `properties:update` permission and are audit-logged.

| Method | Path | Returns |
|---|---|---|
| GET | `/api/ml/models` | Both models' metrics, split, confusion matrices, SHAP and caveats |
| GET | `/api/properties/:id/prediction` | Stored predictions with probabilities, SHAP factors and basis |
| POST | `/api/properties/:id/prediction` | Re-runs `ml/predict.py` for one property (about 8 s) |
| GET | `/api/properties/:id/ownership` | Ownership timeline events |
| GET | `/api/properties/:id/document-consistency` | `{ fields, missing }` |
| GET | `/api/properties/:id/report` | Full report payload, including `consistency.missing` and `dataNotes` |
| PATCH | `/api/documents/:id` | `{ corrections?, confirm? }` saves a review (the existing `{ action: "trigger_ocr" }` still works) |

## 5. Database changes (applied with `prisma db push`)

- **`Document`:** new fields `correctedData` (JSON, default `{}`), `reviewStatus` (default `unreviewed`), `reviewedBy` and `reviewedAt`.
- **New model `MlPrediction`:** fields `tenantId`, `propertyId`, `modelKind`, `modelName`, `modelVersion`, `label`, `probabilities`, `explanation`, `features`, `note`, `createdAt`. It allows one row per property per model kind and is indexed on `(tenantId, modelKind)`.
- **Backup.** A copy of the database from before the change is at `prisma/dev.db.before-ml-upgrade-*.bak`, which is git-ignored.

## 6. Test results

- `npx vitest run`: 24 files, **493 tests passed**, 0 failed.
- `npx tsc --noEmit`: clean.
- `npm run lint`: 0 errors. The warnings are unused imports and two hook-dependency warnings, most of them already there before this work.
- `npm run build`: passes; all 44 static pages are generated.
- **Live endpoint checks.** Run against the dev server as the demo Admin:
  - Every endpoint above returned 200.
  - A review with an unknown field was rejected with 400.
  - A valid correction showed up in the consistency view and was then reverted.
  - The re-run prediction worked.
- **UI check.** Every new view was opened in the browser and loaded real data with no console errors.

## 7. Known issues

- **Bug found and fixed during integration.** `risk.engine.ts` had been saved with one non-UTF-8 byte. Tests passed, but the Next.js compiler refused the file. It has been fixed.
- **Docker.** The runtime image (`runner` stage) has no Python, so re-running a prediction from the UI fails in Docker. Reading stored predictions works.
- **Hard-coded provider name.** Some existing AI labels in `document-verification/page.tsx` and `properties/[id]/page.tsx` name one AI provider even when the other provider is configured.
- **Light theme.** The app has no working light theme, so the new pages were checked in the dark theme only.
- **Not tested:** printed output (only the print CSS was checked) and narrow or mobile screens (only 1440 px wide).
- **Small datasets.** The OCR name accuracy of 35/37 was tuned on the same five scans it was measured on. The price model's test split has 164 rows.

## 8. Integrations still pending

- Retrain and re-score automatically when new properties are added (today it is manual).
- Python in the Docker runtime image, or a separate prediction service.
- Linking eCourts search results to a property is manual by design.

## 9. How to run

```powershell
npm install
npx prisma db push
npm run ml:install   # Python packages for ml/
npm run ml:train     # writes ml/artifacts/*/metrics.json and model.joblib
npm run ml:predict   # scores every property into MlPrediction
npm run dev
```

The new pages are at `/ml-models`, on the property page (the **Model Predictions** tab, plus panels in the **Documents** tab), in the review panel on `/document-verification`, and at `/properties/<id>/report`.
