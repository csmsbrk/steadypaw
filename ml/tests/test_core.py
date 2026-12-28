import numpy as np
import pandas as pd
import pytest

from steadypaw.appeal_data import centre, clean_text, prepare
from steadypaw.appeal_features import STYLE_NAMES, read_lexicon, style
from steadypaw.evaluate import appeal_report, group_bootstrap
from steadypaw.groups import group_folds, linked_groups


def experiments(n=60, seed=0):
    rng = np.random.default_rng(seed)
    rows = [(f"t{t}", t, 4000, rng.integers(20, 200)) for t in range(n) for _ in range(4)]
    return pd.DataFrame(rows, columns=["grp", "story", "impressions", "clicks"])


def test_true_click_rate_scores_perfectly_and_random_scores_half():
    d = experiments()
    r = appeal_report(d, {"truth": d.clicks / d.impressions, "random": np.random.default_rng(1).random(len(d))}, 50)
    assert r["scores"]["truth"]["clear_accuracy"] == 1
    assert abs(r["scores"]["random"]["clear_accuracy"] - 0.5) < 0.12


def test_scoring_a_later_slice_uses_that_slices_scores():
    # The feasibility test had this bug: a slice was scored with rows from the start of the file.
    d = experiments()
    later = (d.story >= 30).to_numpy()
    truth = (d.clicks / d.impressions).to_numpy()
    assert appeal_report(d[later], {"truth": truth[later]}, 20)["scores"]["truth"]["clear_accuracy"] == 1
    with pytest.raises(ValueError):
        appeal_report(d[later], {"truth": truth}, 20)


def test_links_chain_across_keys_and_ignore_missing():
    g = linked_groups(["a", "a", "b", "c", "d"], [None, "x", "x", None, None])
    assert g[0] == g[1] == g[2]
    assert len({g[0], g[3], g[4]}) == 3


def test_folds_never_split_a_group():
    groups = np.random.default_rng(0).integers(0, 40, 500)
    folds = group_folds(groups)
    assert all(len(set(folds[groups == g])) == 1 for g in set(groups))
    assert np.bincount(folds).min() > 60


def test_prepare_drops_faulty_dates_and_stops_stories_crossing_sets():
    def test(name, set_, when, a, b, image):
        return [(when, name, h, image, 3000, 50, set_) for h in (a, b)]

    rows = (
        test("t1", "confirmatory", "2014-05-01", "Same story", "Other wording", "i1")
        + test("t2", "holdout", "2014-06-01", "Same story", "Third wording", "i2")
        + test("t3", "confirmatory", "2013-09-01", "Faulty A", "Faulty B", "i3")
        + test("t4", "confirmatory", "2014-07-01", "Clean A", "Clean B", "i4")
    )
    cols = ["created_at", "clickability_test_id", "headline", "eyecatcher_id", "impressions", "clicks", "set"]
    assert set(prepare(pd.DataFrame(rows, columns=cols)).clickability_test_id) == {"t2", "t4"}


def test_centre_removes_group_means():
    x = centre(np.array([[1.0], [3.0], [10.0], [10.0]]), ["a", "a", "b", "b"], np.array([1.0, 3.0, 1.0, 1.0]))
    assert np.allclose(x[:, 0], [-1.5, 0.5, 0, 0])


def test_style_has_a_value_per_name_and_survives_empty_text():
    lex = read_lexicon("hungry\t-1.5\t0\t[]\n:)\t2.0\t0\t[]")
    assert lex == {"hungry": -1.5}
    s = dict(zip(STYLE_NAMES, style("She is HUNGRY, help?", lex)))
    assert (s["negative_words"], s["all_caps_words"], s["question"], s["third_person"]) == (1, 1, 1, 1)
    assert len(style("", lex)) == len(STYLE_NAMES)


def test_clean_text():
    assert clean_text("A &amp; <b>B</b>\n C") == "A & B C"


def test_group_bootstrap_keeps_groups_whole():
    groups = np.array([0, 0, 0, 1, 1])
    seen = group_bootstrap(groups, lambda i: (i < 3).sum() % 3 + (i >= 3).sum() % 2, 30)
    assert (seen == 0).all()
