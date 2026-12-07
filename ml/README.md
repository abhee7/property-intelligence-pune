# PropIntel ML

Two model kinds, each comparing logistic regression, random forest and XGBoost. The best on **validation** macro-F1 is saved; test is reported once.

| kind | label | labels are | use |
|---|---|---|---|
| `price_tier` | asking rate per sq ft tier: low / fair / high (train-split tertiles) | **real** (public Kaggle Pune listings) | flags listings priced unusually for what they are |
| `rule_surrogate` | PropIntel's own risk level (Minimal..Critical) | **rule engine output over synthetic legal data** | demonstration only |

`rule_surrogate` measures how well a model copies PropIntel's rules. It says nothing about real-world risk, and its near-perfect scores are expected.

## Setup

```
python -m pip install --user -r ml/requirements.txt
```

## Train

```
python ml/train.py                      # both kinds, writes artifacts and ml/MODEL_REPORT.md
python ml/train.py --kind price_tier    # one kind (does not rewrite MODEL_REPORT.md)
```

Needs `data/pune-real-estate/listings.csv` and `prisma/dev.db` (override with `--db`). Outputs `ml/artifacts/<kind>/metrics.json` and `model.joblib`.

## Predict

```
python ml/predict.py --all                     # every non-deleted property; upserts MlPrediction rows
python ml/predict.py --property <propertyId>   # one property; prints {"predictions": [...]} and upserts
```

On error: exit code 1 and `{"error": "..."}`. Each prediction has probabilities, the top 8 SHAP contributions for the predicted class (one-hot columns summed back to their source feature) and, for `price_tier`, a note comparing the predicted tier with the tier of the listed rate.

`price_tier` is skipped for properties without Kaggle listing metadata or an area (land plots, synthetic relistings and conflict records); `--all` prints how many.

## Caveats

- `price_tier` learns asking prices from one portal snapshot of Pune; it is a reference point, not a valuation. Properties already in the training data are scored in-sample, so their agreement is flattering.
- The price comparison note uses the listing's own rate per sq ft (`metadata.ratePerSqft`, the basis the tiers were built on); if absent it falls back to price / area, which can differ because the listed rate is not always on carpet area.
- Moderate accuracy (see `MODEL_REPORT.md`) is expected: price and rate are deliberately not features.
- See `MODEL_REPORT.md` for the metrics tables, confusion matrices and top SHAP features, regenerated on each full train.
