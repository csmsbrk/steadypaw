"""Listings, leak-proof groups and features for the long-wait model."""

import io
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import pandas as pd

from .groups import linked_groups
from .paths import petfinder

BASE = "petfinder-adoption-prediction/"
CATEGORIES = [
    "Type", "Breed1", "Breed2", "Gender", "Color1", "Color2", "Color3", "MaturitySize", "FurLength",
    "Vaccinated", "Dewormed", "Sterilized", "Health", "State",
]  # fmt: skip
ANIMAL_FACTS = CATEGORIES + ["Age", "Quantity"]
# A rescuer can change these to move up the queue, so the funding model never sees them.
CHANGEABLE = ["Fee", "PhotoAmt", "VideoAmt", "description_length", "has_name", "rescuer_listings"]


def read_listings():
    d = pd.read_csv(io.BytesIO(petfinder().read(BASE + "train/train.csv")))
    d["long_wait"] = (d.AdoptionSpeed == 4).astype(int)
    d["description_length"] = d.Description.fillna("").str.len()
    d["has_name"] = d.Name.notna().astype(int)
    d["rescuer_listings"] = d.groupby("RescuerID").PetID.transform("size")
    return d


def _hash_batch(names):
    import imagehash
    from PIL import Image

    out = []
    for name, content in petfinder().read_many(names):
        image = Image.open(io.BytesIO(content))
        image.draft("L", (64, 64))
        out.append((name.rsplit("/", 1)[1][: -len("-1.jpg")], str(imagehash.phash(image.convert("L")))))
    return out


def profile_photo_hashes():
    """A perceptual hash per profile photo. Matching hashes mean the same picture."""
    names = [n for n in petfinder().names(BASE + "train_images/") if n.endswith("-1.jpg")]
    batches = [names[i : i + 1000] for i in range(0, len(names), 1000)]
    with ProcessPoolExecutor() as pool:
        return dict(pair for batch in pool.map(_hash_batch, batches) for pair in batch)


def load():
    d = read_listings()
    d["group"] = linked_groups(d.RescuerID, d.PetID.map(profile_photo_hashes()))
    return d
