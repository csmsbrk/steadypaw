"""Turn an appeal into numbers. The browser must reproduce every line of this file."""

import re
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from .paths import DATA

MAX_TOKENS = 64
STYLE_NAMES = [
    "characters", "characters_squared", "words", "word_length", "question", "exclamation", "digit", "quote",
    "ellipsis", "full_stops", "commas", "positive_words", "negative_words", "tone", "you", "first_person",
    "third_person", "this_these", "question_words", "all_caps_words", "capitalised_share",
]  # fmt: skip
YOU = {"you", "your"}
FIRST = {"i", "my", "me", "we", "our"}
THIRD = {"he", "his", "she", "her", "him"}
POINTING = {"this", "these", "that"}
ASKING = {"how", "why", "what", "who", "when"}


def read_lexicon(text):
    rows = (line.split("\t") for line in text.splitlines() if line.count("\t") > 1)
    # Only plain words can match the word pattern below, so emoticons are dropped.
    return {r[0]: float(r[1]) for r in rows if re.fullmatch(r"[A-Za-z']+", r[0])}


def style(text, lexicon):
    words = re.findall(r"[A-Za-z']+", text)
    lower = [w.lower() for w in words]
    tone = [lexicon.get(w, 0.0) for w in lower]
    n = max(len(words), 1)
    has = lambda group: float(any(w in group for w in lower))  # noqa: E731
    return [
        len(text), len(text) ** 2 / 100, len(words), sum(map(len, words)) / n,
        float("?" in text), float("!" in text), float(bool(re.search(r"[0-9]", text))),
        float('"' in text or "\u201c" in text), float("..." in text), text.count("."), text.count(","),
        sum(t > 0 for t in tone), sum(t < 0 for t in tone), sum(tone),
        has(YOU), has(FIRST), has(THIRD), has(POINTING), has(ASKING),
        sum(w.isupper() and len(w) > 1 for w in words), sum(w[0].isupper() for w in words) / n,
    ]  # fmt: skip


class Embedder:
    """all-MiniLM-L6-v2, quantised. Always one text at a time: batching changes the answers."""

    def __init__(self, folder=DATA / "minilm"):
        import onnxruntime as ort
        from tokenizers import Tokenizer

        options = ort.SessionOptions()
        options.intra_op_num_threads = 1
        self.session = ort.InferenceSession(str(folder / "model_quantized.onnx"), options)
        self.tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))
        self.tokenizer.no_padding()
        self.tokenizer.enable_truncation(MAX_TOKENS)

    def one(self, text):
        ids = np.array([self.tokenizer.encode(text).ids], dtype=np.int64)
        feeds = {"input_ids": ids, "attention_mask": np.ones_like(ids), "token_type_ids": np.zeros_like(ids)}
        mean = self.session.run(None, feeds)[0][0].mean(axis=0)
        return mean / np.linalg.norm(mean)

    def many(self, texts, workers=4):
        with ThreadPoolExecutor(workers) as pool:
            return np.vstack(list(pool.map(self.one, texts, chunksize=64)))
