"""Join the screen recording and the voiceover, and write captions. Usage: build.py <work folder> <output.mp4>"""
import json, subprocess, sys
from pathlib import Path
import numpy as np, soundfile as sf

work, out = Path(sys.argv[1]), Path(sys.argv[2])
run = json.loads((work / "times.json").read_text())
captions = {name: caption for name, caption, _ in json.loads((Path(__file__).parent / "script.json").read_text())}
probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", work / "screen.mkv"], capture_output=True, text=True, check=True)
lead = float(probe.stdout) - run["finish"]  # the camera starts a moment before the first line
rate = 24000
track = np.zeros(int((run["finish"] + 0.5) * rate), dtype=np.float32)
stamp = lambda t: "%02d:%02d:%02d,%03d" % (t // 3600, t // 60 % 60, t % 60, t * 1000 % 1000)
srt = []
for i, (name, at) in enumerate(run["times"], 1):
    audio, r = sf.read(work / "audio" / f"{name}.wav", dtype="float32")
    assert r == rate
    start = at + 0.2
    first = int(start * rate)
    track[first:first + len(audio)] += audio[:len(track) - first]
    srt.append(f"{i}\n{stamp(start)} --> {stamp(start + len(audio) / rate)}\n{captions[name]}\n")
sf.write(work / "voice.wav", track, rate)
out.with_suffix(".srt").write_text("\n".join(srt))
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{lead:.3f}", "-i", work / "screen.mkv", "-i", work / "voice.wav", "-t", f"{run['finish']:.3f}",
                "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ar", "48000",
                "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out], check=True)
print("lead", round(lead, 2), "length", round(run["finish"], 1))
