"""Train price_tier and rule_surrogate models. Usage: python ml/train.py [--kind price_tier|rule_surrogate|all] [--db prisma/dev.db]"""
import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import hashlib
import platform

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support, roc_auc_score
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.utils.class_weight import compute_sample_weight

sys.path.insert(0, str(Path(__file__).parent))
import common as C  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
NAMES = ["logistic_regression", "random_forest", "xgboost"]


def lib_versions():
    import sklearn, xgboost, shap
    return {"python": platform.python_version(), "scikit-learn": sklearn.__version__, "xgboost": xgboost.__version__,
            "shap": shap.__version__, "pandas": pd.__version__, "numpy": np.__version__}


def split(X, y, strat):
    Xtr, Xtmp, ytr, ytmp, str_, stmp = train_test_split(X, y, strat, test_size=0.4, stratify=strat, random_state=C.SEED)
    Xva, Xte, yva, yte = train_test_split(Xtmp, ytmp, test_size=0.5, stratify=stmp, random_state=C.SEED)
    return Xtr, Xva, Xte, ytr, yva, yte


def per_class(y, pred, classes):
    k = len(classes)
    p, r, f, sup = precision_recall_fscore_support(y, pred, labels=range(k), zero_division=0)
    out = {c: {"precision": float(p[i]), "recall": float(r[i]), "f1": float(f[i]), "support": int(sup[i])} for i, c in enumerate(classes)}
    for avg in ("macro", "weighted"):
        ap, ar, af, _ = precision_recall_fscore_support(y, pred, labels=range(k), average=avg, zero_division=0)
        out[f"{avg} avg"] = {"precision": float(ap), "recall": float(ar), "f1": float(af), "support": int(sup.sum())}
    return out


def score(pipe, X, y, k, classes):
    pred = pipe.predict(X)
    proba = pipe.predict_proba(X)
    p, r, f, _ = precision_recall_fscore_support(y, pred, average="macro", zero_division=0, labels=range(k))
    out = {"accuracy": accuracy_score(y, pred), "precisionMacro": p, "recallMacro": r, "f1Macro": f}
    if len(set(y)) == k:
        out["rocAucOvr"] = roc_auc_score(y, proba, multi_class="ovr", average="macro", labels=list(range(k)))
    else:
        out["rocAucOvr"] = None
        out["rocAucOvrNote"] = f"not computed: only {len(set(y))} of {k} classes present in this split"
    out = {a: (float(b) if isinstance(b, (float, np.floating)) else b) for a, b in out.items()}
    out["perClass"] = per_class(y, pred, classes)
    return out


def run(kind, Xtr, Xva, Xte, ytr, yva, yte, classes, features, extra_artifact, meta):
    k = len(classes)
    share = np.bincount(ytr, minlength=k) / len(ytr)
    balanced = bool(share.min() < 0.5 * share.max())
    sw = compute_sample_weight("balanced", ytr) if balanced else None
    models, fitted = [], {}
    for name in NAMES:
        pipe = C.build_pipeline(kind, name, k, balanced)
        pipe.fit(Xtr, ytr, **({"clf__sample_weight": sw} if (balanced and name == "xgboost") else {}))
        fitted[name] = pipe
        cm = confusion_matrix(yte, pipe.predict(Xte), labels=range(k))
        models.append({"name": name, "validation": score(pipe, Xva, yva, k, classes), "test": score(pipe, Xte, yte, k, classes),
                       "confusionMatrix": {"labels": classes, "matrix": cm.tolist()}})
        print(name, "val F1", round(models[-1]["validation"]["f1Macro"], 4), "test F1", round(models[-1]["test"]["f1Macro"], 4))
    sel = max(models, key=lambda m: m["validation"]["f1Macro"])["name"]
    pipe = fitted[sel]
    # global SHAP on the validation split of the selected model
    Xt, names = C.transform(pipe, Xva)
    bg = np.asarray(C.transform(pipe, Xtr.sample(min(100, len(Xtr)), random_state=C.SEED))[0])
    sv = C.shap_3d(pipe, Xt, bg)
    agg, srcs = C.aggregate(sv, names, C.source_map(pipe.named_steps["pre"]))
    imp = np.abs(agg).mean(axis=(0, 2))
    gshap = sorted(({"feature": s, "meanAbsShap": float(v)} for s, v in zip(srcs, imp)), key=lambda d: -d["meanAbsShap"])
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    version = f"{kind}-{today}"
    metrics = {
        "kind": kind, **meta["head"], "classes": classes,
        "split": {"train": len(ytr), "validation": len(yva), "test": len(yte), "method": "stratified 60/20/20, seed 42"},
        "features": features, "models": models, "selected": sel, "selectionReason": "highest validation macro-F1",
        "globalShap": gshap,
        "classBalance": {c: int(n) for c, n in zip(classes, np.bincount(np.concatenate([ytr, yva, yte]), minlength=k))},
        "imbalanceHandling": ("balanced class weights (LR, RF) and balanced sample weights (XGBoost), applied to training only"
                              if balanced else "none needed: class shares in train are within 2x of each other"),
        "trainedAt": datetime.now(timezone.utc).isoformat(), "version": version,
        "dataSha256": meta.get("dataSha256"), "libraries": lib_versions(), "caveats": meta["caveats"],
    }
    out = ROOT / "ml" / "artifacts" / kind
    out.mkdir(parents=True, exist_ok=True)
    (out / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    joblib.dump({"pipeline": pipe, "classes": classes, "features": features, "kind": kind, "modelName": sel,
                 "version": version, "background": bg, "shapSource": "validation", **extra_artifact},
                out / "model.joblib")
    print(kind, "selected", sel)
    return metrics


def train_price_tier():
    csv = ROOT / "data/pune-real-estate/listings.csv"
    digest = hashlib.sha256(csv.read_bytes()).hexdigest()
    raw = pd.read_csv(csv)
    n0 = len(raw)
    raw = raw.drop_duplicates()
    n_dup = n0 - len(raw)
    df = C.csv_to_frame(raw)
    n1 = len(df)
    eda_input = (raw, df.copy(), n0, n_dup)
    df = df[df["rate"].notna() & (df["rate"] > 0)].reset_index(drop=True)
    n_norate = n1 - len(df)
    # split assignment only: stratify on a provisional tertile; the real labels use train-only thresholds below
    prov = pd.qcut(df["rate"], 3, labels=False)
    Xtr, Xva, Xte, rtr, rva, rte = split(df[C.PT_FEATURES], df["rate"], prov)
    t1, t2 = np.quantile(rtr, [1 / 3, 2 / 3])
    lab = lambda r: np.digitize(r, [t1, t2], right=True).astype(int)  # <=t1 low, <=t2 fair, else high
    ytr, yva, yte = lab(rtr.values), lab(rva.values), lab(rte.values)
    caveats = [
        "Labels are real: tiers of the listed rate per sq ft in a public Kaggle Pune listings dataset (asking prices, not registered sale prices).",
        f"Tier thresholds are the 1/3 and 2/3 quantiles of the TRAIN split's rate: low <= {t1:.0f}, fair <= {t2:.0f}, high above (Rs per sq ft).",
        "Price and rate are not features. The split was stratified on a provisional tertile of the full data's rate (to balance the splits); labels, preprocessing and model choice use train-only information.",
        f"Dataset: {n0} raw rows, {n_dup} exact duplicate rows removed, {n_norate} rows without a usable rate dropped, {len(df)} rows used.",
        "Listings are one portal snapshot for Pune; the model may not generalise to other cities, time periods or off-market properties.",
        "Status is derived (under construction if a possession date is listed, otherwise ready to move); society name is not used (too many values).",
        "A tier prediction is a reference point for asking price, not a valuation.",
    ]
    meta = {"head": {"labelSource": "real",
                     "description": "Tier (low/fair/high) of a listing's asking rate per sq ft, from real Kaggle Pune listings, predicted from property attributes without using price."},
            "caveats": caveats, "dataSha256": digest}
    caveats.append("Predictions for listings in the training split are out-of-fold (5-fold CV inside the train split, same hyperparameters); validation/test listings use the final model; unseen properties use the final model. Reported metrics are unaffected.")
    m = run("price_tier", Xtr, Xva, Xte, ytr, yva, yte, C.PT_CLASSES, C.PT_FEATURES,
            {"thresholds": {"low_max": float(t1), "fair_max": float(t2)}}, meta)
    write_eda(*eda_input, df)
    # out-of-fold models so train-split listings are never scored by a model that saw them
    path = ROOT / "ml" / "artifacts" / "price_tier" / "model.joblib"
    art = joblib.load(path)
    balanced = bool(np.bincount(ytr, minlength=3).min() < 0.5 * np.bincount(ytr, minlength=3).max())
    folds, basis = [], {}
    for ix, name in ((Xva.index, "held_out"), (Xte.index, "held_out")):
        for k in df.loc[ix, "key"]:
            basis[k] = (name, None)
    for f, (a, b) in enumerate(StratifiedKFold(5, shuffle=True, random_state=C.SEED).split(Xtr, ytr)):
        p = C.build_pipeline("price_tier", art["modelName"], 3, balanced)
        sw = compute_sample_weight("balanced", ytr[a]) if balanced and art["modelName"] == "xgboost" else None
        p.fit(Xtr.iloc[a], ytr[a], **({"clf__sample_weight": sw} if sw is not None else {}))
        folds.append(p)
        for k in df.loc[Xtr.index[b], "key"]:
            basis[k] = ("out_of_fold", f)
    art["folds"], art["listingBasis"] = folds, basis
    joblib.dump(art, path)
    return m


def write_eda(raw, parsed, n0, n_dup, clean):
    """Descriptive statistics of the listings. Written for people to read; nothing here feeds thresholds or model selection."""
    q = [0, .01, .05, .10, .25, .50, .75, .90, .95, .99, 1]
    rate = clean["rate"]
    dist = {f"p{round(x * 100)}": float(rate.quantile(x)) for x in q}
    vc = lambda col, n=None: [{"value": str(k), "count": int(v)} for k, v in clean[col].fillna("missing").value_counts().head(n).items()]
    num = ["bhk", "carpet_area", "floor_no", "total_floors", "bathrooms", "balconies", "parking_spaces"]
    corr = {c: (None if clean[c].nunique() < 2 else float(clean[c].corr(rate))) for c in num}
    rows = {"raw": n0, "afterDuplicateRemoval": n0 - n_dup, "afterRateFilter": len(clean), "duplicatesRemoved": n_dup,
            "noUsableRateDropped": len(parsed) - len(clean)}
    eda = {"source": "data/pune-real-estate/listings.csv", "rows": rows,
           "missingRawColumns": {c: int(v) for c, v in raw.isna().sum().items()},
           "missingParsedFeatures": {c: int(v) for c, v in clean[C.PT_FEATURES].isna().sum().items()},
           "ratePerSqft": {"count": len(rate), "mean": float(rate.mean()), "std": float(rate.std()), "quantiles": dist},
           "topLocalities": vc("locality", 15), "localityCount": int(clean["locality"].nunique()),
           "propertyType": vc("kind"), "bhk": vc("bhk"),
           "correlationWithRate": corr, "correlationNote": "Pearson correlation of each numeric feature with rate per sq ft, over rows that have both values.",
           "generatedAt": datetime.now(timezone.utc).isoformat()}
    out = ROOT / "ml" / "artifacts" / "price_tier"
    out.mkdir(parents=True, exist_ok=True)
    (out / "eda.json").write_text(json.dumps(eda, indent=2), encoding="utf-8")
    L = ["# Price listings EDA", "", "Generated by `ml/train.py` from `data/pune-real-estate/listings.csv`; descriptive only, not used for thresholds or model selection.", "",
         f"Rows: {n0} raw, {n_dup} exact duplicates removed ({n0 - n_dup}), {rows['noUsableRateDropped']} without a usable rate dropped, {len(clean)} used.", "",
         "## Rate per sq ft (Rs)", "", "| quantile | rate |", "|---|---|"]
    L += [f"| {k} | {v:,.0f} |" for k, v in dist.items()]
    L += ["", f"Mean {rate.mean():,.0f}, std {rate.std():,.0f}.", "", f"## Top 15 localities (of {eda['localityCount']})", "", "| locality | listings |", "|---|---|"]
    L += [f"| {d['value']} | {d['count']} |" for d in eda["topLocalities"]]
    for title, key in (("Property type", "propertyType"), ("BHK", "bhk")):
        L += ["", f"## {title}", "", "| value | listings |", "|---|---|"] + [f"| {d['value']} | {d['count']} |" for d in eda[key]]
    L += ["", "## Correlation with rate per sq ft", "", "| feature | Pearson r |", "|---|---|"]
    L += [f"| {c} | {'n/a' if v is None else f'{v:.3f}'} |" for c, v in corr.items()]
    L += ["", "## Missing values (parsed features, rows used)", "", "| feature | missing |", "|---|---|"]
    L += [f"| {c} | {n} |" for c, n in eda["missingParsedFeatures"].items()]
    L += ["", "Raw CSV missing values are in `eda.json` (`missingRawColumns`).", ""]
    (ROOT / "ml" / "EDA.md").write_text("\n".join(L), encoding="utf-8")


def train_surrogate(db):
    df = C.surrogate_frame(db)
    df = df[df["label"].notna()].reset_index(drop=True)
    classes = [c for c in C.SR_CLASSES if c in set(df["label"])]
    y = df["label"].map({c: i for i, c in enumerate(classes)}).values
    Xtr, Xva, Xte, ytr, yva, yte = split(df[C.SR_FEATURES], y, y)
    caveats = [
        "DEMONSTRATION ONLY. Labels come from PropIntel's own rule engine (RiskScore.riskLevel) over generated (synthetic) legal data, not from real outcomes.",
        "The score therefore measures how well a model reproduces the rules, not real-world property risk. High accuracy is expected and proves nothing about reality.",
        "Classes are very imbalanced; class/sample weights used. Rare classes have only a handful of examples in validation/test, so per-class figures and ROC-AUC are very noisy.",
        f"{len(df)} properties with a risk score; stratified split was possible for all classes, none merged or dropped.",
        "Features are raw signals the rule engine also reads, so near-perfect agreement is likely.",
    ]
    meta = {"head": {"labelSource": "rule_engine",
                     "description": "Risk level (Minimal..Critical) assigned by PropIntel's rule engine, reproduced by a model from raw per-property signals."},
            "caveats": caveats}
    return run("rule_surrogate", Xtr, Xva, Xte, ytr, yva, yte, classes, C.SR_FEATURES, {}, meta)


def pct(x):
    return "n/a" if x is None else f"{x:.3f}"


def report(ms):
    L = ["# Model report", "", "Generated by `ml/train.py` from the real `metrics.json` files; every number below came from code that ran.", ""]
    for m in ms:
        L += [f"## {m['kind']} ({m['labelSource']} labels)", "", m["description"], "",
              f"Version `{m['version']}`, trained {m['trainedAt']}. Split: train {m['split']['train']}, validation {m['split']['validation']}, test {m['split']['test']} ({m['split']['method']}).",
              f"Class balance (all rows): {m['classBalance']}. Imbalance handling: {m['imbalanceHandling']}.", "",
              "| model | split | accuracy | precision (macro) | recall (macro) | F1 (macro) | ROC-AUC (OvR) |", "|---|---|---|---|---|---|---|"]
        for mo in m["models"]:
            for s in ("validation", "test"):
                v = mo[s]
                L.append(f"| {mo['name']} | {s} | {pct(v['accuracy'])} | {pct(v['precisionMacro'])} | {pct(v['recallMacro'])} | {pct(v['f1Macro'])} | {pct(v['rocAucOvr'])} |")
        L += ["", f"Selected: **{m['selected']}** ({m['selectionReason']}). Test figures were looked at once, after selection.", "",
              "Test confusion matrix of the selected model (rows = actual, columns = predicted):", "",
              "| actual \\ predicted | " + " | ".join(m["classes"]) + " |", "|---|" + "---|" * len(m["classes"])]
        sel = next(x for x in m["models"] if x["name"] == m["selected"])
        for lab, row in zip(m["classes"], sel["confusionMatrix"]["matrix"]):
            L.append(f"| {lab} | " + " | ".join(map(str, row)) + " |")
        L += ["", "Top features by mean |SHAP| (validation split, selected model):", ""]
        L += [f"{i + 1}. {g['feature']}: {g['meanAbsShap']:.4f}" for i, g in enumerate(m["globalShap"][:8])]
        L += ["", "Caveats:", ""] + [f"- {c}" for c in m["caveats"]] + [""]
    (ROOT / "ml" / "MODEL_REPORT.md").write_text("\n".join(L), encoding="utf-8")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--kind", default="all", choices=["all", "price_tier", "rule_surrogate"])
    ap.add_argument("--db", default=str(ROOT / "prisma" / "dev.db"))
    a = ap.parse_args()
    if a.kind == "all":
        report([train_price_tier(), train_surrogate(a.db)])
    else:
        (train_price_tier if a.kind == "price_tier" else lambda: train_surrogate(a.db))()
        print("Run with --kind all to regenerate MODEL_REPORT.md")
