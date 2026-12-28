import numpy as np

from steadypaw import longwait_data
from steadypaw.train_longwait import calibration_error, score_export, top_share


def test_funding_model_never_sees_fields_a_rescuer_can_change():
    assert not set(longwait_data.ANIMAL_FACTS) & set(longwait_data.CHANGEABLE)
    banned = ("photo", "video", "fee", "name", "description", "rescuer")
    assert not [f for f in longwait_data.ANIMAL_FACTS if any(b in f.lower() for b in banned)]


def test_top_share_splits_ties_evenly():
    y = np.array([1, 0, 1, 0, 0, 0, 0, 0, 0, 0])
    assert top_share(y, np.arange(10)[::-1].astype(float), 0.2) == 0.5
    assert top_share(y, np.zeros(10), 0.2) == 0.2


def test_calibration_error():
    y = np.array([0, 1] * 50)
    assert calibration_error(y, np.full(100, 0.5)) == 0
    assert abs(calibration_error(y, np.full(100, 0.9)) - 0.4) < 1e-9


def test_exported_tree_handles_an_unseen_category():
    export = {"features": ["Breed1", "Age"], "category_levels": {"Breed1": [5, 9]},
              "trees": [[0, [1], False, 1.0, [1, 6.0, True, 0.0, -1.0]]]}  # fmt: skip
    assert score_export(export, {"Breed1": 9, "Age": 1}) > 0.7
    assert score_export(export, {"Breed1": 777, "Age": 1}) == 0.5
