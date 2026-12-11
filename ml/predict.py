"""Score properties and upsert MlPrediction rows.
python ml/predict.py --all | --property <id>   [--db prisma/dev.db]
Prints JSON on stdout; on error prints {"error": "..."} and exits 1."""
import argparse
import json
import sqlite3
import sys
import uuid
import warnings
from datetime import datetime, timezone
from pathlib import Path

warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).parent))
import joblib  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
import common as C  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent


def explain(art, X, pred_idx, pipe):
    Xt, names = C.transform(pipe, X)
    sv = C.shap_3d(pipe, Xt, art["background"])
    agg, srcs = C.aggregate(sv, names, C.source_map(pipe.named_steps["pre"]))
    out = []
    for i in range(len(X)):
        row = agg[i, :, pred_idx[i]]
        top = np.argsort(-np.abs(row))[:8]
        out.append([{"feature": srcs[j], "value": _py(X.iloc[i][srcs[j]]), "shap": float(row[j])} for j in top])
    return out


def _py(v):
    if v is None or (isinstance(v, float) and np.isnan(v)) or v is pd.NA:
        return None
    return v.item() if hasattr(v, "item") else v


def tier_of(rate, th):
    return "low" if rate <= th["low_max"] else "fair" if rate <= th["fair_max"] else "high"


ANOMALY = {0: "in_line", 1: "somewhat_unusual", 2: "far_from"}


def price_check(label, props, th):
    """Returns (note, anomaly). anomaly is in_line | somewhat_unusual | far_from, or None when no rate is available."""
    m = props["metadata"]
    rate = m.get("ratePerSqft")
    basis = "listed rate"
    if not rate and props.get("price") and props.get("areaSqft"):
        rate, basis = props["price"] / props["areaSqft"], "price / area"
    if not rate:
        return f"Predicted tier {label}; no listed price or rate to compare against.", None
    actual = tier_of(rate, th)
    gap = abs(C.PT_CLASSES.index(label) - C.PT_CLASSES.index(actual))
    base = f" (predicted {label}, listed {actual}; {basis} Rs {rate:,.0f}/sq ft)"
    text = {2: "Listed price is far from what similar listings cost", 1: "Listed price is somewhat unusual compared with similar listings",
            0: "Listed price is in line with similar listings"}[gap]
    return text + base, ANOMALY[gap]


def upsert(con, tenant, pid, art, label, proba, expl, feats, note):
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f")[:-3]
    con.execute(
        """INSERT INTO MlPrediction (id,tenantId,propertyId,modelKind,modelName,modelVersion,label,probabilities,explanation,features,note,createdAt)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,CAST(strftime('%s','now') AS INTEGER)*1000)
           ON CONFLICT(propertyId,modelKind) DO UPDATE SET tenantId=excluded.tenantId, modelName=excluded.modelName,
             modelVersion=excluded.modelVersion, label=excluded.label, probabilities=excluded.probabilities,
             explanation=excluded.explanation, features=excluded.features, note=excluded.note, createdAt=excluded.createdAt""",
        ("ml_" + uuid.uuid4().hex, tenant, pid, art["kind"], art["modelName"], art["version"], label,
         json.dumps(proba), json.dumps(expl), json.dumps(feats), note))


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--all", action="store_true")
    g.add_argument("--property")
    ap.add_argument("--db", default=str(ROOT / "prisma" / "dev.db"))
    a = ap.parse_args()
    arts = {}
    for kind in ("price_tier", "rule_surrogate"):
        p = ROOT / "ml" / "artifacts" / kind / "model.joblib"
        if p.exists():
            arts[kind] = joblib.load(p)
    if not arts:
        raise RuntimeError("No trained model found. Run: python ml/train.py")
    con = sqlite3.connect(a.db)
    con.row_factory = sqlite3.Row
    q = "SELECT id,tenantId,price,areaSqft,metadata FROM Property WHERE deletedAt IS NULL"
    rows = [dict(r) for r in con.execute(q + (" AND id=?" if a.property else ""), (a.property,) if a.property else ())]
    if a.property and not rows:
        raise RuntimeError(f"Property not found: {a.property}")
    for r in rows:
        r["metadata"] = json.loads(r["metadata"] or "{}")
    byid = {r["id"]: r for r in rows}
    preds, skipped = [], []

    def finish(art, ids, X, notes=None, pipe=None, basis=None):
        pipe = pipe or art["pipeline"]
        proba = pipe.predict_proba(X)
        idx = proba.argmax(axis=1)
        expl = explain(art, X, idx, pipe)
        for n, pid in enumerate(ids):
            label = art["classes"][idx[n]]
            pr = {c: float(p) for c, p in zip(art["classes"], proba[n])}
            feats = {k: _py(v) for k, v in X.iloc[n].items()}
            if basis:
                feats["basis"] = basis
            note, anomaly = notes(label, byid[pid]) if notes else (None, None)
            if notes:
                feats["anomaly"] = anomaly
            upsert(con, byid[pid]["tenantId"], pid, art, label, pr, expl[n], feats, note)
            preds.append({"propertyId": pid, "modelKind": art["kind"], "modelName": art["modelName"], "modelVersion": art["version"],
                          "label": label, "probabilities": pr, "explanation": expl[n], "features": feats, "note": note})

    if "price_tier" in arts:
        art = arts["price_tier"]
        feats = {r["id"]: C.property_features(r) for r in rows}
        ids = [i for i, f in feats.items() if f]
        skipped = [i for i, f in feats.items() if not f]
        if ids:
            X = pd.DataFrame([feats[i] for i in ids], index=ids)[C.PT_FEATURES]
            groups = {}
            for i in ids:
                r = byid[i]
                k = C.listing_key(r["metadata"].get("sourceTitle"), r["price"], r["metadata"].get("ratePerSqft"), r["metadata"].get("floor"))
                b, f = art["listingBasis"].get(k, ("new_property", None))
                groups.setdefault((b, f), []).append(i)
            for (b, f), gid in groups.items():
                pipe = art["folds"][f] if b == "out_of_fold" else art["pipeline"]
                finish(art, gid, X.loc[gid], lambda label, r: price_check(label, r, art["thresholds"]), pipe=pipe, basis=b)
    if "rule_surrogate" in arts:
        df = C.surrogate_frame(a.db)
        df = df[df["propertyId"].isin(byid)].reset_index(drop=True)
        if len(df):
            finish(arts["rule_surrogate"], list(df["propertyId"]), df[C.SR_FEATURES])
    con.commit()
    con.close()
    if a.property:
        print(json.dumps({"predictions": preds, "skipped": {"price_tier": skipped}}, default=str))
    else:
        counts = {}
        for p in preds:
            counts[p["modelKind"]] = counts.get(p["modelKind"], 0) + 1
        print(json.dumps({"written": counts, "skipped": {"price_tier": len(skipped), "reason": "no Kaggle listing metadata or area (e.g. land plots)"},
                          "skippedIds": skipped}))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"error": str(e)}))
        sys.exit(1)
