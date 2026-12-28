import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
MODELS = ROOT / "models"
RESULTS = ROOT / "docs" / "results"
KAGGLE = Path("/kaggle/input")


class Files:
    """The same inputs, whether they are a downloaded zip (here) or an unpacked folder (on Kaggle)."""

    def __init__(self, archive, marker):
        self.archive, self.folder = archive, None
        if not archive.exists():
            for depth in range(5):
                found = next(KAGGLE.glob("*/" * depth + marker), None)
                if found:
                    self.folder = Path(str(found)[: -len(marker)])
                    break
            else:
                raise FileNotFoundError(f"{marker}: run ml/scripts/fetch_data.sh, or add the dataset to the notebook")

    def read(self, name):
        if self.folder:
            return (self.folder / name).read_bytes()
        with zipfile.ZipFile(self.archive) as z:
            return z.read(name)

    def read_many(self, names):
        if self.folder:
            yield from ((n, (self.folder / n).read_bytes()) for n in names)
        else:
            with zipfile.ZipFile(self.archive) as z:
                yield from ((n, z.read(n)) for n in names)

    def names(self, prefix):
        if self.folder:
            return sorted(prefix + p.name for p in (self.folder / prefix).iterdir())
        with zipfile.ZipFile(self.archive) as z:
            return sorted(n for n in z.namelist() if n.startswith(prefix))


def petfinder():
    return Files(DATA / "petfinder" / "all.zip", "petfinder-adoption-prediction/train/train.csv")


def upworthy():
    return Files(DATA / "upworthy" / "upworthy.zip", "vader_lexicon.txt")
