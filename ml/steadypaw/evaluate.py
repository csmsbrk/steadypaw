"""Scores and confidence intervals. Resampling is always by whole group, never by row."""

import numpy as np


def clear_pairs(d, z_min=1.96):
    """Every pair of headlines in the same test and image: left row, right row, left won, clear winner."""
    clicks, shown = d.clicks.to_numpy(float), d.impressions.to_numpy(float)
    rate = clicks / shown
    rows = []
    for idx in d.groupby("grp").indices.values():
        for a in range(len(idx)):
            for b in range(a + 1, len(idx)):
                i, j = idx[a], idx[b]
                pooled = (clicks[i] + clicks[j]) / (shown[i] + shown[j])
                se = np.sqrt(pooled * (1 - pooled) * (1 / shown[i] + 1 / shown[j]))
                if se > 0:
                    z = (rate[i] - rate[j]) / se
                    rows.append((i, j, z > 0, abs(z) > z_min))
    left, right, won, clear = map(np.array, zip(*rows))
    return left, right, won, clear


def appeal_report(d, scores, draws=2000, seed=0):
    """Accuracy on clear pairs and click lift from following each score, with 95% ranges.

    `scores` maps a name to one score per row of `d`, in the same order.
    """
    for name, s in scores.items():
        if len(s) != len(d):
            raise ValueError(f"{name}: {len(s)} scores for {len(d)} rows. Pass scores for these rows only.")
    d = d.reset_index(drop=True)
    names = list(scores)
    s = np.column_stack([np.asarray(scores[n], float) for n in names])
    story_ids, story = np.unique(d.story, return_inverse=True)
    n_story = len(story_ids)

    left, right, won, clear = clear_pairs(d)
    right_call = np.where(s[left] == s[right], 0.5, ((s[left] > s[right]) == won[:, None]).astype(float))
    pair_story = story[left]
    add = lambda values, where: np.column_stack(  # noqa: E731
        [np.bincount(where, values[:, j], n_story) for j in range(values.shape[1])]
    )
    hits, n_clear = add(right_call[clear], pair_story[clear]), np.bincount(pair_story[clear], minlength=n_story)

    rate = (d.clicks / d.impressions).to_numpy()
    picked, average, owner = [], [], []
    for idx in d.groupby("grp").indices.values():
        if rate[idx].mean() > 0:
            picked.append(rate[idx[s[idx].argmax(axis=0)]])
            average.append(rate[idx].mean())
            owner.append(story[idx[0]])
    picked, average = add(np.array(picked), np.array(owner)), np.bincount(owner, average, n_story)

    def measure(weight):
        return weight @ hits / (weight @ n_clear), weight @ picked / (weight @ average) - 1

    rng = np.random.default_rng(seed)
    boot = [measure(np.bincount(rng.integers(0, n_story, n_story), minlength=n_story)) for _ in range(draws)]
    acc_b, lift_b = (np.array([b[k] for b in boot]) for k in (0, 1))
    acc, lift = measure(np.ones(n_story))
    out = {"stories": n_story, "groups": len(owner), "pairs": len(left), "clear_pairs": int(clear.sum()), "scores": {}}
    for j, name in enumerate(names):
        out["scores"][name] = {
            "clear_accuracy": round(float(acc[j]), 4), "clear_accuracy_95": interval(acc_b[:, j]),
            "all_pairs_accuracy": round(float(right_call[:, j].mean()), 4),
            "lift": round(float(lift[j]), 4), "lift_95": interval(lift_b[:, j]),
        }  # fmt: skip
    out["_draws"] = {"names": names, "accuracy": acc_b, "lift": lift_b}
    return out


def interval(values):
    return [round(float(v), 4) for v in np.percentile(values, [2.5, 97.5])]


def group_bootstrap(groups, measure, draws=1000, seed=0):
    """Resample whole groups and call `measure(row_indices)` each time."""
    _, codes = np.unique(np.asarray(groups), return_inverse=True)
    order = np.argsort(codes, kind="stable")
    members = np.split(order, np.cumsum(np.bincount(codes))[:-1])
    rng = np.random.default_rng(seed)
    return np.array(
        [measure(np.concatenate([members[g] for g in rng.integers(0, len(members), len(members))])) for _ in range(draws)]
    )
