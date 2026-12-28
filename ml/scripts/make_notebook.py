"""Build notebooks/steadypaw.ipynb from the repository's own modules, so the notebook and the app can't drift apart."""

from pathlib import Path

import nbformat as nbf

ROOT = Path(__file__).resolve().parents[2]
CODE = ROOT / "ml" / "steadypaw"
cells = []


def text(s):
    cells.append(nbf.v4.new_markdown_cell(s.strip()))


def code(s, hide=False):
    cells.append(nbf.v4.new_code_cell(s.strip(), metadata={"_kg_hide-input": True, "jupyter": {"source_hidden": True}} if hide else {}))


def module(name):
    code(f"%%writefile ml/steadypaw/{name}.py\n" + (CODE / f"{name}.py").read_text(), hide=True)


text("""
# SteadyPaw: the models behind the monthly care fund

SteadyPaw does two jobs, and each one needs a model.

1. **The appeal coach** helps a rescuer choose between a few versions of an appeal.
2. **The monthly fund** puts animals likely to wait longest at the front of the queue for care costs.

This notebook trains, tests and exports both. The live app uses the exported files.

**What it doesn't do:** neither model predicts donations. One ranks wording by likely clicks, and the other estimates waiting time.
""")
text("""
## Set-up

You need the competition data, the [Upworthy Research Archive](https://www.kaggle.com/datasets/barkadiusz/upworthy-research-archive) (CC BY 4.0) and internet access for a 23 MB language model (Apache 2.0). A GPU isn't needed.

The cells that write `.py` files hold the project's real code. They're folded to keep this page readable.
""")
code("%pip install -q onnxruntime tokenizers imagehash")
code("""
import os, sys, urllib.request
os.makedirs("ml/steadypaw", exist_ok=True)
os.makedirs("data/minilm", exist_ok=True)
open("ml/steadypaw/__init__.py", "w").close()
sys.path.insert(0, os.path.abspath("ml"))

# A fixed revision, so the browser and this notebook use the same bytes.
hub = "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/"
for remote, name in [("onnx/model_quantized.onnx", "model_quantized.onnx"), ("tokenizer.json", "tokenizer.json")]:
    if not os.path.exists(f"data/minilm/{name}"):
        urllib.request.urlretrieve(hub + remote, f"data/minilm/{name}")
""")
for name in ["paths", "groups", "evaluate", "appeal_data", "appeal_features", "train_appeal", "longwait_data", "train_longwait", "figures"]:
    module(name)

text("""
## 1. Who waits longest?

"Long wait" means not adopted within 100 days. Only totals are shown here, never individual listings.
""")
code("""
import contextlib, io, json, warnings
import numpy as np, pandas as pd
warnings.filterwarnings("ignore")
from steadypaw import figures, longwait_data, train_appeal, train_longwait

pets = longwait_data.read_listings()
photos = pd.cut(pets.PhotoAmt, [-1, 0, 1, 4, 99], labels=["No photos", "1 photo", "2 to 4 photos", "5 or more"])
share = pets.groupby(photos, observed=True).long_wait.mean()
print(f"{len(pets):,} listings from {pets.RescuerID.nunique():,} rescuers. {pets.long_wait.mean():.1%} waited over 100 days.")
figures.bars("Animals with no photos wait longest", "Share of listings not adopted within 100 days", share.to_dict(), ["No photos"])
""")
text("""
That is a trap for a fund. If money followed this signal, a rescuer could move an animal up the queue by deleting its photos.

So the funding model sees **only facts about the animal**: age, breed, colour, size, fur, health, vaccinations, state and how many are in the listing. Photos, videos, wording, name, fee and the rescuer's listing count are all left out. Section 4 shows what that costs.
""")

text("""
## 2. The appeal coach

**Data.** 32,487 randomised headline tests run by Upworthy, a news site, from 2013 to 2015. Within a test, visitors were randomly shown different headlines for the same story, so the wording caused the difference in clicks.

**Cleaning.** We drop a period the archive's authors warn about, tests shown to uneven numbers of people, and any training story that also appears in the holdout.

**Model.** Each headline becomes 384 numbers from a small language model plus 21 style measures. A ridge regression learns which differences *within the same test and image* go with more clicks.

**Test.** Pass marks were set before the holdout was scored: over 55% correct on clear winners, better than the best simple rule, and at least 3% more clicks than a random pick.
""")
code("""
with contextlib.redirect_stdout(io.StringIO()):
    train_appeal.main()
appeal = json.load(open("docs/results/appeal.json"))
hold = appeal["holdout"]
rows = {"Most words": "most words", "Style only": "style only", "Coach": "embeddings and style"}
figures.bars("The coach picks the better headline 73% of the time",
             f"Correct on {hold['clear_pairs']:,} holdout pairs with a clear winner. Lines are 95% ranges. A coin flip gets 50%.",
             {k: hold["scores"][v]["clear_accuracy"] for k, v in rows.items()}, ["Coach"],
             ranges={k: hold["scores"][v]["clear_accuracy_95"] for k, v in rows.items()})
pd.DataFrame({name: {"Test groups": r["groups"], "Clear pairs": r["clear_pairs"],
                     "Correct on clear pairs": f"{r['scores']['embeddings and style']['clear_accuracy']:.1%}",
                     "Correct on all pairs": f"{r['scores']['embeddings and style']['all_pairs_accuracy']:.1%}",
                     "Clicks against a random pick": f"{r['scores']['embeddings and style']['lift']:+.1%}"}
              for name, r in appeal.items() if name.startswith("holdout")}).T
""")
text("""
**When it should stay quiet.** Many pairs are nearly tied. The coach names a winner only when the gap between scores is wide enough that the higher score was right at least two times in three, measured on training stories the model hadn't seen. Otherwise it says "too close to call" and suggests testing both.
""")
code("""
line = appeal["too_close_to_call"]
table = {f"Gap {r['gap']:.2f} to {r['gap'] + 0.05:.2f}": r["correct"] for r in line["out_of_fold_training_pairs"][:9]}
figures.bars("Bigger gaps between scores can be trusted more", f"Share of pairs in the right order. Blue: the coach names a winner (gap of {line['clear_gap']} or more).",
             table, [k for k in table if float(k.split()[1]) >= line["clear_gap"]])
""")
text("""
**Limits.** It learned from US news headlines in English, and a click isn't a donation. The holdout was scored twice in development: once in a first test, and once after the code was rewritten to match the browser. No setting changed between them.
""")

text("""
## 3. Learning from real supporters

Because of those limits, a rescuer can publish two versions and split visitors evenly. The app waits for a set number of visitors before naming a winner. This simulation shows why.

**Everything in this section is made-up data.**
""")
code("""
rng = np.random.default_rng(0)
visitors, base, looks, runs = 7600, 0.05, 20, 4000

def tests(rate_a, rate_b):
    # Clicks arriving in 20 equal batches, for each simulated test.
    step = visitors // looks
    a = rng.binomial(step, rate_a, (runs, looks)).cumsum(1)
    b = rng.binomial(step, rate_b, (runs, looks)).cumsum(1)
    n = step * np.arange(1, looks + 1)
    p = (a + b) / (2 * n)
    return (b - a) / n / np.sqrt(np.maximum(p * (1 - p), 1e-9) * 2 / n)

same, better = tests(base, base), tests(base, base * 1.2)
figures.bars("Checking early names a false winner far more often",
             "SIMULATED: two identical appeals, 5% click rate, 7,600 visitors each",
             {"Wait for all visitors": (abs(same[:, -1]) > 1.96).mean(), "Stop at the first 'win' (20 checks)": (abs(same) > 1.96).any(1).mean()},
             ["Wait for all visitors"])
print(f"SIMULATED: when one version really is 20% better, waiting finds it {(better[:, -1] > 1.96).mean():.0%} of the time.")
""")

text("""
## 4. Who is likely to wait longest?

**Split.** Five folds, repeated with three seeds. Each rescuer stays in one fold, and so do rescuers who share a matching profile photo. Mixing them would let the model recognise a rescuer instead of learning about animals.

**Pass marks, set first.** Beat "oldest first" on AUC and in the top 10%, and keep average calibration error under 3 points. LightGBM is used only if it beats logistic regression.
""")
code("""
with contextlib.redirect_stdout(io.StringIO()):
    train_longwait.main()
wait = json.load(open("docs/results/longwait.json"))
m = wait["models"]
names = {"Oldest first": "oldest first", "Logistic regression": "logistic, animal facts", "SteadyPaw (LightGBM)": "LightGBM, animal facts"}
values = {"Any listing": wait["base_rate"], **{k: m[v]["top_10_percent"] for k, v in names.items()}}
figures.bars("64% of the model's top 10% really did wait over 100 days",
             "Of the 10% ranked highest, the share not adopted within 100 days. Lines are 95% ranges.",
             values, ["SteadyPaw (LightGBM)"], ranges={k: m[v]["top_10_percent_95"] for k, v in names.items()})
pd.DataFrame({k: {"AUC": m[v]["auc"], "95% range": "{} to {}".format(*m[v]["auc_95"]), "Calibration error": m[v].get("calibration_error", "")}
              for k, v in {**names, "Every field (not used)": "LightGBM, every field"}.items()}).T
""")
code("""
cost = wait["differences"]["LightGBM, every field minus LightGBM, animal facts"]
print("Leaving out fields a rescuer could change costs {:.3f} AUC (95% range {} to {}).".format(cost["auc"], *cost["auc_95"]))
s = wait["slices"]
order = ["rescuers with 1 listing", "rescuers with 2 to 20", "rescuers with over 20", "no photo", "dogs", "cats", "injured"]
figures.gaps("It underrates animals with no photos, and one-off rescuers", "Share waiting over 100 days, by group",
             [(k[0].upper() + k[1:], s[k]["actual"], s[k]["predicted"]) for k in order])
""")
text("""
We accept that cost, because the alternative rewards worse listings. The photo gap is deliberate: the model isn't shown photo counts. The gap for one-off rescuers is a side effect, so the app doesn't rely on the score alone: no rescuer gets more than 10% of a month's fund unless money would go unspent, a person approves every payment, and the review screen warns operators about this gap.
""")

text("""
## 5. What it costs to run, and what it might raise

Both models run without a model server, so there is **no inference bill**. The coach runs in the visitor's browser, and the long-wait model runs inside the database.

The giving rates below are **planning assumptions, not forecasts**. There's no PetFinder.my donation data to check them against. Fees are Billplz's published card auto-deduct price (2.3% plus RM1.25), billed monthly.
""")
code("""
rows = {}
for name, rate, gift in [("Low", 0.005, 10), ("Base", 0.01, 15), ("High", 0.02, 20)]:
    givers = 1000 * rate
    fees = givers * (gift * 0.023 + 1.25)
    rows[name] = {"Share giving": f"{rate:.1%}", "Monthly gift": f"RM{gift}", "Raised": f"RM{givers * gift:.0f}", "Fees": f"RM{fees:.0f}",
                  "Left for care": f"RM{givers * gift - fees:.0f}", "Hosting at launch": "RM0", "Inference": "RM0"}
print("Per 1,000 monthly users. Beyond the free plan, hosting is US$25 a month in total, or about RM10 per 1,000 users at 10,000 users (assuming RM4 to the dollar).")
pd.DataFrame(rows)
""")
text("""
## 6. The files the app uses

`models/appeal.json` goes to the browser and `models/longwait.json` goes into the database. The project's tests check that both give the same answers as this code.

## Credits

- Pet data: PetFinder.my, through this competition
- Upworthy Research Archive: Matias, Munger, Le Quere and Ebersole (2021), CC BY 4.0
- Language model: all-MiniLM-L6-v2, Apache 2.0
- Word tone list: VADER by C.J. Hutto, MIT
""")
code("""
for f in ["appeal.json", "longwait.json"]:
    print(f"{f}: {os.path.getsize('models/' + f) / 1024:.0f} KB")
""")
book = nbf.v4.new_notebook(cells=cells, metadata={
    "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"}, "language_info": {"name": "python"}})
for i, c in enumerate(book.cells):
    c["id"] = f"cell-{i}"
out = ROOT / "notebooks" / "steadypaw.ipynb"
out.parent.mkdir(exist_ok=True)
nbf.write(book, out)
print(out, len(cells), "cells")
