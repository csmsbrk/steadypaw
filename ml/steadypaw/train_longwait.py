"""Validate, choose and export the long-wait model."""

import json

import lightgbm as lgb
import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler

from . import longwait_data as data
from .evaluate import group_bootstrap, interval
from .groups import group_folds
from .paths import MODELS, RESULTS

SEEDS = (0, 1, 2)


def logistic(columns):
    numbers = [c for c in columns if c not in data.CATEGORIES]
    prepare = ColumnTransformer([
        ("categories", OneHotEncoder(min_frequency=50, handle_unknown="infrequent_if_exist"), data.CATEGORIES),
        ("numbers", make_pipeline(FunctionTransformer(np.log1p), StandardScaler()), numbers),
        # Waits rise then fall with age, so give the straight-line model age bands too.
        ("age", OneHotEncoder(handle_unknown="ignore"), ["age_band"]),
    ])  # fmt: skip
    return make_pipeline(prepare, LogisticRegression(C=0.3, max_iter=3000))


def boosted(seed=0):
    return lgb.LGBMClassifier(
        n_estimators=300, learning_rate=0.03, num_leaves=15, min_child_samples=40, subsample=0.8, subsample_freq=1,
        colsample_bytree=0.7, reg_lambda=5, cat_smooth=30, random_state=seed, n_jobs=4, verbose=-1,
    )  # fmt: skip


def with_bands(d):
    d["age_band"] = np.digitize(d.Age, [2, 4, 7, 13, 25, 37, 61])
    return d


def as_categories(x):
    return x.assign(**{c: x[c].astype("category") for c in data.CATEGORIES})


def out_of_fold(d, columns, kind):
    """Average prediction per listing over the fold seeds, always from models that never saw its group."""
    total = np.zeros(len(d))
    x_all = as_categories(d[columns]) if kind == "boosted" else d[columns + ["age_band"]]
    for seed in SEEDS:
        folds = group_folds(d.group, seed=seed)
        for f in range(5):
            tr, te = folds != f, folds == f
            model = boosted(seed) if kind == "boosted" else logistic(columns)
            total[te] += model.fit(x_all[tr], d.long_wait[tr]).predict_proba(x_all[te])[:, 1]
    return total / len(SEEDS)


def top_share(y, score, share=0.10):
    """Of the listings ranked highest, how many really waited over 100 days? Ties are shared out evenly."""
    k = int(round(len(y) * share))
    cut = np.partition(score, -k)[-k]
    sure, tied = score > cut, score == cut
    return (y[sure].sum() + (k - sure.sum()) * y[tied].mean()) / k


def calibration_error(y, p, bins=10):
    cells = np.array_split(np.argsort(p, kind="stable"), bins)
    return float(sum(len(c) * abs(y[c].mean() - p[c].mean()) for c in cells) / len(y))


def main():
    d = with_bands(data.load())
    y = d.long_wait.to_numpy()
    print(f"{len(d):,} listings, {d.RescuerID.nunique():,} rescuers, {d.group.nunique():,} linked groups")
    everything = data.ANIMAL_FACTS + data.CHANGEABLE
    scores = {
        "oldest first": d.Age.to_numpy(float),
        "logistic, animal facts": out_of_fold(d, data.ANIMAL_FACTS, "logistic"),
        "LightGBM, animal facts": out_of_fold(d, data.ANIMAL_FACTS, "boosted"),
        "LightGBM, every field": out_of_fold(d, everything, "boosted"),
    }
    names = list(scores)

    def measure(i):
        return [[roc_auc_score(y[i], s[i]), top_share(y[i], s[i])] for s in scores.values()]

    everyone = np.arange(len(d))
    point, draws = np.array(measure(everyone)), group_bootstrap(d.group, measure, 500)
    report = {
        "listings": len(d), "groups": int(d.group.nunique()), "base_rate": round(float(y.mean()), 4),
        "base_rate_brier": round(float(y.mean() * (1 - y.mean())), 4), "models": {}, "differences": {}, "slices": {},
    }  # fmt: skip
    for j, name in enumerate(names):
        row = {"auc": round(point[j, 0], 4), "auc_95": interval(draws[:, j, 0]),
               "top_10_percent": round(point[j, 1], 4), "top_10_percent_95": interval(draws[:, j, 1])}  # fmt: skip
        if name != "oldest first":
            row["brier"] = round(brier_score_loss(y, scores[name]), 4)
            row["calibration_error"] = round(calibration_error(y, scores[name]), 4)
        report["models"][name] = row
    for a, b in [(1, 0), (2, 0), (2, 1), (3, 2)]:
        gap = draws[:, a] - draws[:, b]
        report["differences"][f"{names[a]} minus {names[b]}"] = {
            "auc": round(point[a, 0] - point[b, 0], 4), "auc_95": interval(gap[:, 0]),
            "top_10_percent": round(point[a, 1] - point[b, 1], 4), "top_10_percent_95": interval(gap[:, 1]),
        }  # fmt: skip
    use_boosted = report["differences"][f"{names[2]} minus {names[1]}"]["auc_95"][0] > 0
    chosen = names[2] if use_boosted else names[1]
    report["chosen"] = chosen

    s = scores[chosen]
    slices = {
        "dogs": d.Type == 1, "cats": d.Type == 2, "under 3 months": d.Age < 3, "3 to 12 months": d.Age.between(3, 12),
        "over 12 months": d.Age > 12, "rescuers with 1 listing": d.rescuer_listings == 1,
        "rescuers with 2 to 20": d.rescuer_listings.between(2, 20), "rescuers with over 20": d.rescuer_listings > 20,
        "injured": d.Health > 1, "no photo": d.PhotoAmt == 0,
    }  # fmt: skip
    for name, mask in slices.items():
        m = mask.to_numpy()
        report["slices"][name] = {"listings": int(m.sum()), "actual": round(float(y[m].mean()), 3),
                                  "predicted": round(float(s[m].mean()), 3), "auc": round(roc_auc_score(y[m], s[m]), 3)}  # fmt: skip

    MODELS.mkdir(exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    if use_boosted:
        x = as_categories(d[data.ANIMAL_FACTS])
        model = boosted().fit(x, y)
        levels = {c: [int(v) for v in x[c].cat.categories] for c in data.CATEGORIES}
        dump = model.booster_.dump_model()
        export = {"kind": "lightgbm", "features": data.ANIMAL_FACTS, "category_levels": levels,
                  "trees": [compact(t["tree_structure"]) for t in dump["tree_info"]]}  # fmt: skip
        check = d.sample(200, random_state=0)
        ours = [score_export(export, r) for r in check[data.ANIMAL_FACTS].to_dict("records")]
        theirs = model.predict_proba(x.loc[check.index])[:, 1]
        assert np.allclose(ours, theirs, atol=1e-6), "exported trees disagree with LightGBM"
    else:
        model = logistic(data.ANIMAL_FACTS).fit(d[data.ANIMAL_FACTS + ["age_band"]], y)
        prepare, line = model[0], model[-1]
        scaler = prepare.named_transformers_["numbers"][-1]
        export = {"kind": "logistic", "features": data.ANIMAL_FACTS, "terms": prepare.get_feature_names_out().tolist(),
                  "weights": line.coef_[0].round(8).tolist(), "intercept": round(float(line.intercept_[0]), 8),
                  "log1p_mean": scaler.mean_.tolist(), "log1p_sd": scaler.scale_.tolist()}  # fmt: skip
    export["purpose"] = "Chance a listing is not adopted within 100 days. Not a measure of need or of donations."
    (MODELS / "longwait.json").write_text(json.dumps(export, separators=(",", ":")) + "\n")
    (RESULTS / "longwait.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=1))


def compact(node):
    """A leaf is a number. A split is [feature, categories or threshold, missing goes left, left, right]."""
    if "leaf_value" in node:
        return round(node["leaf_value"], 8)
    if node["decision_type"] == "==":
        rule = [int(v) for v in node["threshold"].split("||")]
    else:
        rule = node["threshold"]
    return [node["split_feature"], rule, node["default_left"], compact(node["left_child"]), compact(node["right_child"])]


def score_export(export, animal):
    """Reference scorer for the exported trees. The server code must match it."""
    row = [
        export["category_levels"][f].index(animal[f])
        if f in export["category_levels"] and animal[f] in export["category_levels"][f]
        else (-1 if f in export["category_levels"] else animal[f])
        for f in export["features"]
    ]
    total = 0.0
    for node in export["trees"]:
        while isinstance(node, list):
            feature, rule, _, left, right = node
            goes_left = row[feature] in rule if isinstance(rule, list) else row[feature] <= rule
            node = left if goes_left else right
        total += node
    return float(1 / (1 + np.exp(-total)))


if __name__ == "__main__":
    main()
