"""Listings, leak-proof groups and features for the long-wait model."""

import io
import zipfile
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import pandas as pd

from .groups import linked_groups
from .paths import DATA

ZIP = DATA / "petfinder" / "all.zip"
BASE = "petfinder-adoption-prediction/"
CATEGORIES = [
    "Type", "Breed1", "Breed2", "Gender", "Color1", "Color2", "Color3", "MaturitySize", "FurLength",
    "Vaccinated", "Dewormed", "Sterilized", "Health", "State",
]  # fmt: skip
ANIMAL_FACTS = CATEGORIES + ["Age", "Quantity"]
# A rescuer can change these to move up the queue, so the funding model never sees them.
CHANGEABLE = ["Fee", "PhotoAmt", "VideoAmt", "description_length", "has_name", "rescuer_listings"]


def read_listings():
    with zipfile.ZipFile(ZIP) as z, z.open(BASE + "train/train.csv") as f:
        d = pd.read_csv(f)
    d["long_wait"] = (d.AdoptionSpeed == 4).astype(int)
    d["description_length"] = d.Description.fillna("").str.len()
    d["has_name"] = d.Name.notna().astype(int)
    d["rescuer_listings"] = d.groupby("RescuerID").PetID.transform("size")
    return d


def _hash_batch(names):
    import imagehash
    from PIL import Image

    out = []
    with zipfile.ZipFile(ZIP) as z:
        for name in names:
            image = Image.open(io.BytesIO(z.read(name)))
            image.draft("L", (64, 64))
            out.append((name.rsplit("/", 1)[1][: -len("-1.jpg")], str(imagehash.phash(image.convert("L")))))
    return out


def profile_photo_hashes():
    """A perceptual hash per profile photo. Matching hashes mean the same picture."""
    with zipfile.ZipFile(ZIP) as z:
        names = [n for n in z.namelist() if n.startswith(BASE + "train_images/") and n.endswith("-1.jpg")]
    batches = [names[i : i + 1000] for i in range(0, len(names), 1000)]
    with ProcessPoolExecutor() as pool:
        return dict(pair for batch in pool.map(_hash_batch, batches) for pair in batch)


def load():
    d = read_listings()
    d["group"] = linked_groups(d.RescuerID, d.PetID.map(profile_photo_hashes()))
    return d
