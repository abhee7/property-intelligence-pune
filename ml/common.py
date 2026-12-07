"""Shared pieces for train.py and predict.py: feature definitions, parsing, model building, SHAP."""
import re
import sqlite3
import numpy as np
import pandas as pd
import shap
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from xgboost import XGBClassifier

SEED = 42
PT_CLASSES = ["low", "fair", "high"]
PT_NUM = ["bhk", "carpet_area", "floor_no", "total_floors", "bathrooms", "balconies", "parking_spaces"]
PT_CAT_LOCALITY = ["locality"]
PT_CAT = ["kind", "furnishing", "transaction", "status", "facing", "ownership"]
PT_FEATURES = PT_CAT_LOCALITY + PT_CAT + PT_NUM

SR_CLASSES = ["MINIMAL", "LOW", "MODERATE", "HIGH", "CRITICAL"]
SR_FEATURES = ["active_cases", "closed_cases", "active_cases_with_stay", "active_fraud_or_title_cases",
               "docs_verified", "docs_discrepancies", "mandatory_doc_types_present", "owner_on_record",
               "duplicate_matches_confirmed", "duplicate_matches_pending",
               "conflict_matches_confirmed", "conflict_matches_pending", "negative_news_mentions"]


# ---------- parsing (mirrors src/modules/dataset/pune-dataset.ts) ----------
def parse_title(title):
    m = re.match(r"^\s*(.*?)\s+for Sale in\s+(.+)$", str(title).strip(), re.I)
    head = m.group(1) if m else str(title)
    rest = m.group(2) if m else ""
    b = re.search(r"(\d+)\s*\+?\s*BHK", head, re.I)
    kind_word = re.sub(r"^\d+\s*\+?\s*BHK\s*", "", head, flags=re.I).strip()
    kind = next((k for k in ["Builder Floor", "Penthouse", "Apartment", "Villa", "Flat", "House"]
                 if k.lower() == kind_word.lower()), "Other")
    parts = [p.strip() for p in rest.split(",") if p.strip()]
    last = re.sub(r"\s*Pune$", "", parts[-1] if parts else "", flags=re.I).strip()
    loc = last or (re.sub(r"\s*Pune$", "", parts[-2], flags=re.I).strip() if len(parts) >= 2 else "Pune")
    return (int(b.group(1)) if b else None), kind, loc


def parse_price(s):
    m = re.match(r"^\s*([\d.,]+)\s*(Cr|Lac|Lakh|L)?", str(s), re.I)
    if not m:
        return None
    v = float(m.group(1).replace(",", ""))
    u = (m.group(2) or "").lower()
    return v * 1e7 if u == "cr" else v * 1e5 if u in ("lac", "lakh", "l") else v


def parse_num(s):
    m = re.match(r"^\s*([\d.,]+)", str(s)) if s is not None and not (isinstance(s, float) and np.isnan(s)) else None
    return float(m.group(1).replace(",", "")) if m and m.group(1).replace(",", "").replace(".", "") else None


def parse_floor(s):
    """'6 out of 12' -> (6, 12); 'Ground out of 5' -> (0, 5); unknown -> (None, None)."""
    if s is None or (isinstance(s, float) and np.isnan(s)):
        return None, None
    t = str(s).lower()
    m = re.match(r"^\s*(ground|lower basement|upper basement|\d+)\s*(?:out of\s*(\d+))?", t)
    if not m:
        return None, None
    f = 0 if not m.group(1).isdigit() else int(m.group(1))
    return f, (int(m.group(2)) if m.group(2) else None)


def parse_parking(s):
    if s is None or (isinstance(s, float) and np.isnan(s)):
        return None
    m = re.match(r"^\s*(\d+)", str(s))
    return int(m.group(1)) if m else None


def _s(v):
    return None if v is None or (isinstance(v, float) and np.isnan(v)) or str(v).strip() == "" else str(v).strip()


def listing_key(title, price, rate, floor):
    """Identifies a listing in both the CSV and the DB (Property.metadata.sourceTitle / price / ratePerSqft / floor)."""
    return (" ".join(str(title).split()), round(price or 0), round(rate or 0), parse_floor(floor))


def csv_to_frame(df):
    """Kaggle listings -> price_tier feature frame + 'rate'. Rows without a usable rate are dropped by caller."""
    rows = []
    for r in df.to_dict("records"):
        bhk, kind, loc = parse_title(r["Title"])
        price, rate = parse_price(r["Price"]), parse_num(r["Rate_per_SqFt"])
        area = parse_num(r["Carpet_Area"]) or parse_num(r["Super_Area"]) or (round(price / rate) if price and rate else None)
        fl, tot = parse_floor(r["Floor"])
        rows.append(dict(
            locality=loc, kind=kind, bhk=bhk, carpet_area=area, floor_no=fl, total_floors=tot,
            furnishing=_s(r["Furnishing"]), transaction=_s(r["Transaction"]),
            status="under_construction" if _s(r["Under_Construction"]) else "ready_to_move",
            facing=_s(r["facing"]), bathrooms=parse_num(r["Bathroom"]), balconies=parse_num(r["Balcony"]),
            parking_spaces=parse_parking(r["Car_Parking"]), ownership=_s(r["Ownership"]), rate=rate,
            key=listing_key(r["Title"], price, rate, r["Floor"])))
    return pd.DataFrame(rows)


def property_features(prop):
    """DB Property row (dict with areaSqft, metadata dict) -> price_tier features, or None if inputs missing."""
    m = prop["metadata"]
    if not m.get("source", "").startswith("kaggle") or not m.get("listingKind") or not m.get("localityRaw"):
        return None
    if not prop.get("areaSqft") or prop["areaSqft"] <= 0:
        return None
    fl, tot = parse_floor(m.get("floor"))
    return dict(
        locality=m["localityRaw"], kind=m["listingKind"], bhk=m.get("bhk"), carpet_area=prop["areaSqft"],
        floor_no=fl, total_floors=tot, furnishing=_s(m.get("furnishing")), transaction=_s(m.get("transaction")),
        status="under_construction" if m.get("possession") else "ready_to_move", facing=_s(m.get("facing")),
        bathrooms=m.get("bathrooms"), balconies=m.get("balconies"), parking_spaces=parse_parking(m.get("parking")),
        ownership=_s(m.get("ownershipType")))


# ---------- surrogate features from SQLite ----------
SR_SQL = """
SELECT p.id AS propertyId, rs.riskLevel AS label,
 (SELECT COUNT(DISTINCT c.id) FROM CourtCasePropertyLink l JOIN CourtCase c ON c.id=l.caseId WHERE l.propertyId=p.id AND c.caseStatus='ACTIVE') AS active_cases,
 (SELECT COUNT(DISTINCT c.id) FROM CourtCasePropertyLink l JOIN CourtCase c ON c.id=l.caseId WHERE l.propertyId=p.id AND c.caseStatus<>'ACTIVE') AS closed_cases,
 (SELECT COUNT(DISTINCT c.id) FROM CourtCasePropertyLink l JOIN CourtCase c ON c.id=l.caseId JOIN CourtOrder o ON o.caseId=c.id
    WHERE l.propertyId=p.id AND c.caseStatus='ACTIVE' AND o.isStayOrder=1) AS active_cases_with_stay,
 (SELECT COUNT(DISTINCT c.id) FROM CourtCasePropertyLink l JOIN CourtCase c ON c.id=l.caseId
    WHERE l.propertyId=p.id AND c.caseStatus='ACTIVE' AND l.linkType IN ('FRAUD_ALLEGATION','FRAUD','TITLE_DISPUTE')) AS active_fraud_or_title_cases,
 (SELECT COUNT(*) FROM Document d WHERE d.propertyId=p.id AND d.deletedAt IS NULL AND json_extract(d.extractedData,'$.verification.overall')='verified') AS docs_verified,
 (SELECT COUNT(*) FROM Document d WHERE d.propertyId=p.id AND d.deletedAt IS NULL AND json_extract(d.extractedData,'$.verification.overall')='discrepancies') AS docs_discrepancies,
 (SELECT COUNT(DISTINCT d.documentTypeId) FROM Document d JOIN DocumentType t ON t.id=d.documentTypeId WHERE d.propertyId=p.id AND d.deletedAt IS NULL AND t.isMandatory=1) AS mandatory_doc_types_present,
 (CASE WHEN p.ownerId IS NOT NULL THEN 1 ELSE 0 END) AS owner_on_record,
 (SELECT COUNT(*) FROM PropertyMatch m WHERE (m.propertyAId=p.id OR m.propertyBId=p.id) AND m.matchType IN ('exact_duplicate','possible_match') AND m.status='confirmed') AS duplicate_matches_confirmed,
 (SELECT COUNT(*) FROM PropertyMatch m WHERE (m.propertyAId=p.id OR m.propertyBId=p.id) AND m.matchType IN ('exact_duplicate','possible_match') AND m.status='pending') AS duplicate_matches_pending,
 (SELECT COUNT(*) FROM PropertyMatch m WHERE (m.propertyAId=p.id OR m.propertyBId=p.id) AND m.matchType='conflict' AND m.status='confirmed') AS conflict_matches_confirmed,
 (SELECT COUNT(*) FROM PropertyMatch m WHERE (m.propertyAId=p.id OR m.propertyBId=p.id) AND m.matchType='conflict' AND m.status='pending') AS conflict_matches_pending,
 (SELECT COUNT(*) FROM NewspaperPropertyMention n WHERE n.propertyId=p.id AND n.sentiment='NEGATIVE') AS negative_news_mentions
FROM Property p LEFT JOIN RiskScore rs ON rs.propertyId=p.id
WHERE p.deletedAt IS NULL
"""


def surrogate_frame(db):
    con = sqlite3.connect(db)
    try:
        return pd.read_sql_query(SR_SQL, con)
    finally:
        con.close()


# ---------- models ----------
def build_pipeline(kind, name, n_classes, balanced):
    if kind == "price_tier":
        pre = ColumnTransformer([
            ("num", Pipeline([("imp", SimpleImputer(strategy="median")), ("sc", StandardScaler())]), PT_NUM),
            ("loc", Pipeline([("imp", SimpleImputer(strategy="constant", fill_value="missing")),
                              ("oh", OneHotEncoder(handle_unknown="infrequent_if_exist", min_frequency=10, sparse_output=False))]), PT_CAT_LOCALITY),
            ("cat", Pipeline([("imp", SimpleImputer(strategy="constant", fill_value="missing")),
                              ("oh", OneHotEncoder(handle_unknown="infrequent_if_exist", min_frequency=5, sparse_output=False))]), PT_CAT),
        ])
    else:
        pre = ColumnTransformer([("num", StandardScaler(), SR_FEATURES)])
    cw = "balanced" if balanced else None
    clf = {
        "logistic_regression": LogisticRegression(max_iter=3000, class_weight=cw, random_state=SEED),
        "random_forest": RandomForestClassifier(n_estimators=400, class_weight=cw, random_state=SEED, n_jobs=-1),
        "xgboost": XGBClassifier(n_estimators=300, max_depth=4, learning_rate=0.05, subsample=0.8, colsample_bytree=0.8,
                                 objective="multi:softprob", num_class=n_classes, eval_metric="mlogloss",
                                 random_state=SEED, n_jobs=1),
    }[name]
    return Pipeline([("pre", ColumnTransformer(pre.transformers, verbose_feature_names_out=False)), ("clf", clf)])


def source_map(pre):
    """transformed column name -> source feature name."""
    out = {}
    for _, tr, cols in pre.transformers_:
        if tr == "drop":
            continue
        last = tr.steps[-1][1] if hasattr(tr, "steps") else tr
        names = list(last.get_feature_names_out(cols)) if hasattr(last, "get_feature_names_out") else list(cols)
        if isinstance(last, OneHotEncoder):
            for n in names:
                out[n] = next(c for c in sorted(cols, key=len, reverse=True) if n.startswith(c + "_"))
        else:
            for n, c in zip(names, cols):
                out[n] = c
    return out


def shap_3d(pipe, Xt, background):
    """SHAP values as array (n_samples, n_features_transformed, n_classes)."""
    clf = pipe.named_steps["clf"]
    if isinstance(clf, LogisticRegression):
        sv = shap.LinearExplainer(clf, background).shap_values(Xt)
    else:
        sv = shap.TreeExplainer(clf).shap_values(Xt)
    if isinstance(sv, list):
        sv = np.stack(sv, axis=-1)
    return np.asarray(sv)


def aggregate(sv, names, smap):
    """Sum transformed-column SHAP into source features. sv: (n, f, c) -> (n, s, c), source names."""
    srcs = list(dict.fromkeys(smap[n] for n in names))
    agg = np.zeros((sv.shape[0], len(srcs), sv.shape[2]))
    for j, n in enumerate(names):
        agg[:, srcs.index(smap[n]), :] += sv[:, j, :]
    return agg, srcs


def transform(pipe, X):
    Xt = pipe.named_steps["pre"].transform(X)
    return np.asarray(Xt), list(pipe.named_steps["pre"].get_feature_names_out())
