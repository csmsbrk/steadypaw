"""Clean headline experiments: same test, same image, different wording."""

import html
import re
import zipfile

import numpy as np
import pandas as pd
from scipy.stats import chi2

from .groups import linked_groups
from .paths import DATA

# The archive's authors say randomisation was faulty in this window and advise against using it.
FAULTY_FROM, FAULTY_UNTIL = "2013-06-25", "2014-01-11"
COLUMNS = ["created_at", "clickability_test_id", "headline", "eyecatcher_id", "impressions", "clicks"]


def clean_text(text):
    text = re.sub(r"<[^>]+>", "", html.unescape(str(text)))
    return re.sub(r"\s+", " ", text).strip()


def read_archive(path=DATA / "upworthy" / "upworthy.zip"):
    parts = []
    with zipfile.ZipFile(path) as z:
        for name in ("confirmatory", "exploratory", "holdout"):
            with z.open(f"upworthy-archive-{name}-packages-03.12.2020.csv") as f:
                parts.append(pd.read_csv(f, usecols=COLUMNS, low_memory=False).assign(set=name))
    return pd.concat(parts, ignore_index=True)


def uneven_tests(d, p_below=1e-3):
    """Tests whose versions were shown to suspiciously different numbers of people."""
    by_test = d.groupby("clickability_test_id").impressions
    expected = by_test.transform("mean")
    stat = ((d.impressions - expected) ** 2 / expected).groupby(d.clickability_test_id).sum()
    p = chi2.sf(stat, by_test.size() - 1)
    return set(stat.index[p < p_below])


def prepare(raw):
    d = raw.copy()
    d["created_at"] = pd.to_datetime(d.created_at, format="mixed")
    started = d.groupby("clickability_test_id").created_at.transform("min")
    d = d[~((started >= FAULTY_FROM) & (started < FAULTY_UNTIL))]
    d = d[d.headline.notna() & (d.impressions > 0)]
    d = d[~d.clickability_test_id.isin(uneven_tests(d))].copy()

    d["headline"] = d.headline.map(clean_text)
    image = d.eyecatcher_id
    d["grp"] = d.clickability_test_id + "|" + image.fillna("none")
    d = d.groupby(["set", "clickability_test_id", "grp", "headline"], as_index=False).agg(
        impressions=("impressions", "sum"), clicks=("clicks", "sum"), image=("eyecatcher_id", "first")
    )
    # A story is every test linked by the same headline or image. Stories must not cross sets.
    d["story"] = linked_groups(
        d.clickability_test_id, d.headline.str.lower().str.replace(r"\W+", "", regex=True), d.image
    )
    d = d[d.groupby("grp").headline.transform("size") > 1]
    in_holdout = set(d.story[d.set == "holdout"])
    in_tuning = set(d.story[d.set == "exploratory"])
    leaks = ((d.set == "confirmatory") & d.story.isin(in_holdout | in_tuning)) | (
        (d.set == "exploratory") & d.story.isin(in_holdout)
    )
    return d[~leaks].reset_index(drop=True)


def load():
    return prepare(read_archive())


def click_target(d):
    """Log click rate against the average for the same test and image, with a weight per row."""
    y = np.log((d.clicks + 1) / (d.impressions + 85)).to_numpy()
    w = (d.clicks + 1).to_numpy(float)
    return centre(y[:, None], d.grp, w)[:, 0], np.minimum(w, np.quantile(w, 0.9))


def centre(x, grp, w):
    """Subtract each group's weighted mean, so only differences within a test remain."""
    g = pd.factorize(np.asarray(grp, dtype=object))[0]
    total = np.bincount(g, w)
    means = np.column_stack([np.bincount(g, w * x[:, j]) / total for j in range(x.shape[1])])
    return x - means[g]
