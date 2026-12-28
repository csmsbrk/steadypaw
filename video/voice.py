"""Speak each line of a script with Kokoro (Apache 2.0). Usage: voice.py <model folder> <output folder> [script.json] [speed]"""
import json, sys
from pathlib import Path
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

models, out = Path(sys.argv[1]), Path(sys.argv[2])
script = Path(__file__).parent / (sys.argv[3] if len(sys.argv) > 3 else "script.json")
speed = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
voice = Kokoro(str(models / "kokoro.onnx"), str(models / "voices.bin"))
total, lengths = 0, {}
for name, caption, spoken in json.loads(script.read_text()):
    audio, rate = voice.create(spoken or caption, voice="bf_emma", speed=speed, lang="en-gb")
    loud = np.flatnonzero(abs(audio) > 0.01)
    audio = audio[max(0, loud[0] - rate // 20): loud[-1] + rate // 8]
    sf.write(out / f"{name}.wav", audio, rate)
    lengths[name] = round(len(audio) / rate, 2)
(out / "lengths.json").write_text(json.dumps(lengths))
print(lengths, "total", round(sum(lengths.values()), 1))
