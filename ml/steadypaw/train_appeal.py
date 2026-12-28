"""Train, check and export the appeal-ranking model.

The settings (embeddings plus style, alpha 3) were chosen on the exploratory set during the feasibility test.
"""

import json
import zipfile

import numpy as np
from sklearn.linear_model import Ridge

from . import appeal_data
from .appeal_features import MAX_TOKENS, STYLE_NAMES, Embedder, read_lexicon, style
from .evaluate import appeal_report, interval
from .paths import DATA, MODELS, RESULTS

ALPHA = 3.0
STYLE_SCALE = 0.1  # keeps the 21 style numbers from being penalised far less than the 384 embedding numbers
ANIMALS = r"\b(?:dogs?|cats?|pupp(?:y|ies)|kittens?|pets?|animals?|shelter|elephants?|horses?|birds?|whales?)\b"
GIVING = r"\b(?:donat\w*|charit\w*|fundrais\w*|give|giving|help|save|rescue\w*)\b"


def fit(x, d, rows):
    y, w = appeal_data.click_target(d)
    x = appeal_data.centre(x, d.grp, (d.clicks + 1).to_numpy(float))
    model = Ridge(alpha=ALPHA, fit_intercept=False).fit(x[rows], y[rows], sample_weight=w[rows] / w[rows].mean())
    return model.coef_


def main():
    d = appeal_data.load()
    with zipfile.ZipFile(DATA / "upworthy" / "upworthy.zip") as z:
        lexicon = read_lexicon(z.read("vader_lexicon.txt").decode())
    texts = d.headline.unique()
    print(f"{len(d):,} headlines, {len(texts):,} different. Embedding one at a time...")
    embedder = Embedder()
    position = {t: i for i, t in enumerate(texts)}
    where = d.headline.map(position).to_numpy()
    embedded = embedder.many(texts)[where]
    styles = np.array([style(t, lexicon) for t in texts], float)[where]

    train = d.set.isin(["confirmatory", "exploratory"]).to_numpy()
    test = (d.set == "holdout").to_numpy()
    mean, sd = styles[train].mean(0), styles[train].std(0)
    scaled = (styles - mean) / sd
    x = np.hstack([embedded, scaled * STYLE_SCALE])
    words = styles[:, STYLE_NAMES.index("words")]

    # Style alone is both a baseline and the fallback when the language model cannot load.
    coef, style_coef = fit(x, d, train), fit(scaled, d, train)
    scores = {"most words": words, "style only": scaled @ style_coef, "embeddings and style": x @ coef}
    report = {}
    for name, rows in {
        "holdout": test,
        "holdout, animal headlines": test & d.grp.isin(d.grp[d.headline.str.contains(ANIMALS, case=False)]).to_numpy(),
        "holdout, giving or helping headlines": test
        & d.grp.isin(d.grp[d.headline.str.contains(GIVING, case=False)]).to_numpy(),
    }.items():
        r = appeal_report(d[rows], {k: v[rows] for k, v in scores.items()})
        b = r.pop("_draws")
        for other in (0, 1):
            r[f"embeddings and style minus {b['names'][other]}"] = {
                "clear_accuracy_95": interval(b["accuracy"][:, 2] - b["accuracy"][:, other]),
                "lift_95": interval(b["lift"][:, 2] - b["lift"][:, other]),
            }
        report[name] = r

    MODELS.mkdir(exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    export = {
        "purpose": "Ranks wordings of one appeal by likely clicks. It does not predict donations.",
        "language": "en", "embedding": "Xenova/all-MiniLM-L6-v2@751bff37 quantized, mean pooled, unit length",
        "max_tokens": MAX_TOKENS, "style_names": STYLE_NAMES, "style_mean": mean.round(8).tolist(),
        "style_sd": sd.round(8).tolist(), "embedding_weights": coef[:384].round(8).tolist(),
        "style_weights": (coef[384:] * STYLE_SCALE).round(8).tolist(),
        "style_only_weights": style_coef.round(8).tolist(), "lexicon": lexicon,
    }  # fmt: skip
    (MODELS / "appeal.json").write_text(json.dumps(export, separators=(",", ":")) + "\n")
    # Fixed examples that the browser code must reproduce.
    samples = [
        "Milo waited 214 days. Help us get him through one more month.",
        "Please donate to our shelter", "Can you spare RM15 for Luna's vet bill?",
        "She was found in a drain, HUNGRY and scared... now she needs surgery!",
    ]  # fmt: skip
    parity = []
    for t in samples:
        s = (np.array(style(t, lexicon)) - mean) / sd
        parity.append({"text": t, "score": round(float(np.concatenate([embedder.one(t), s * STYLE_SCALE]) @ coef), 6),
                       "style_only": round(float(s @ style_coef), 6)})  # fmt: skip
    (MODELS / "appeal_parity.json").write_text(json.dumps(parity, indent=2) + "\n")
    (RESULTS / "appeal.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=1))
    print(json.dumps(parity, indent=1))


if __name__ == "__main__":
    main()
