"""Leak-proof grouping: rows that share any key end up in the same group."""

import numpy as np
import pandas as pd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components


def linked_groups(*keys):
    """Give each row a group number. Rows sharing a value in any key, directly or through others, are linked.

    Missing values never link rows.
    """
    n = len(keys[0])
    edges = []
    for key in keys:
        codes = pd.factorize(pd.Series(np.asarray(key, dtype=object)))[0]
        known = codes >= 0
        rows = np.flatnonzero(known)
        first = pd.Series(rows).groupby(codes[known]).transform("first").to_numpy()
        edges.append(np.column_stack([first, rows]))
    edges = np.vstack(edges)
    graph = coo_matrix((np.ones(len(edges)), (edges[:, 0], edges[:, 1])), shape=(n, n))
    return connected_components(graph, directed=False)[1]


def group_folds(groups, k=5, seed=0):
    """Assign whole groups to k folds, largest first, always to the smallest fold so far."""
    groups = np.asarray(groups)
    ids, sizes = np.unique(groups, return_counts=True)
    order = np.random.default_rng(seed).permutation(len(ids))
    order = order[np.argsort(-sizes[order], kind="stable")]
    load = np.zeros(k)
    fold_of = {}
    for i in order:
        f = int(np.argmin(load))
        fold_of[ids[i]] = f
        load[f] += sizes[i]
    return np.array([fold_of[g] for g in groups])
