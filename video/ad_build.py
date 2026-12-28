"""Compose the music, mix it under the voice, and make two videos: the ad alone, and the ad leading into the walkthrough.
Usage: ad_build.py <work folder> [silent]. With "silent" there is music but no voice, as the words are on screen. Needs frames/ from ad.mjs, and screen.mkv and times.json from record.mjs."""
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np, soundfile as sf

here, work, R = Path(__file__).parent, Path(sys.argv[1]), 48000
rng = np.random.default_rng(7)
ad, demo = (json.loads((work / f).read_text()) for f in ("ad-times.json", "times.json"))
words = lambda f: {k: c for k, c, _ in json.loads((here / f).read_text())}
END = "-music" if "silent" in sys.argv else ""
FADE, START = 0.6, 15.35  # the walkthrough skips its own opening, which the ad replaces
BEAT = 60 / 84

def note(midi, length, soft=1.0):
    """A soft felt-piano sound: a few harmonics that fade at different speeds."""
    t = np.arange(int(length * R)) / R
    f = 440 * 2 ** ((midi - 69) / 12)
    wave = sum(a * np.exp(-t * (1.1 + 0.9 * k) * (f / 260) ** 0.4) * np.sin(2 * np.pi * f * k * (1 + 0.0004 * k * k) * t) for k, a in enumerate([1, 0.42 * soft, 0.2 * soft, 0.09 * soft], 1))
    return wave * np.minimum(1, t / 0.006) * np.minimum(1, (length - t) / 0.08)

def strings(midi, length):
    t = np.arange(int(length * R)) / R
    f = 440 * 2 ** ((midi - 69) / 12)
    wave = sum(np.sin(2 * np.pi * f * d * k * t + 3 * k * d) / k ** 1.8 for d in (0.997, 1.0, 1.003) for k in (1, 2, 3, 4))
    return wave / 3 * np.minimum(1, t / 0.7) * np.minimum(1, (length - t) / 0.7)

SAD, WARM = [(45, 60, 64, 69), (41, 57, 60, 65), (48, 55, 60, 64), (43, 55, 59, 62)], [(48, 60, 64, 67), (43, 59, 62, 67), (45, 60, 64, 69), (41, 57, 60, 65)]

def music(total, lift, bed=None):
    """Sparse and minor until the logo, then warm and moving. From `bed` on it stays quietly under the walkthrough."""
    out = np.zeros((int(total * R) + 4 * R, 2))
    def add(sound, at, gain, pan=0.0):
        a = int(at * R)
        if 0 <= a < len(out):
            sound = sound[: len(out) - a]
            out[a:a + len(sound), 0] += sound * gain * (1 - pan); out[a:a + len(sound), 1] += sound * gain * (1 + pan)
    bar = 4 * BEAT
    first = -int(lift // bar)
    last = int((total - lift - 2.6) // bar)
    for n in range(first, last + 1):
        at = lift + n * bar
        if n == last:  # come to rest
            for i, m in enumerate((36, 48, 55, 60, 64, 72)): add(note(m, 4.5), at + i * 0.05, 0.3)
            for m in (48, 60, 64, 67): add(strings(m, 3.6), at, 0.05)
            break
        root, *chord = (SAD if n < 0 else WARM)[n % 4]
        quiet = bed is not None and at >= bed
        if n < 0:
            add(note(root, bar + 1, 0.7), at, 0.34)
            for beat, m in ((0, chord[2] + 12), (1.5, chord[1] + 12), (3, chord[0] + 12)): add(note(m, 3, 0.7), at + beat * BEAT, 0.2, 0.25)
            for m in chord: add(strings(m, bar + 0.7), at, 0.022 + 0.004 * (n - first))
            continue
        add(note(root - 12 if root > 43 else root, bar), at, 0.24 if quiet else 0.42)
        for i, k in enumerate((0, 1, 2, 1, 0, 2, 1, 2)): add(note(chord[k] + 12, 1.6), at + i * BEAT / 2, (0.13 if quiet else 0.21) * (1.15 if i % 4 == 0 else 1), 0.35 if i % 2 else -0.35)
        for m in chord: add(strings(m, bar + 0.7), at, 0.018 if quiet else 0.05)
        if quiet: continue
        for beat in range(4):
            t = np.arange(int(0.28 * R)) / R
            if beat % 2 == 0: add(np.sin(2 * np.pi * (48 * t + 9 * (1 - np.exp(-t * 28)) / 2.8)) * np.exp(-t * 13), at + beat * BEAT, 0.5)
            else:
                clap = rng.normal(size=int(0.12 * R)); add(np.diff(clap, prepend=0) * np.exp(-np.arange(len(clap)) / R * 42), at + beat * BEAT, 0.045)
            for half in (0, 0.5):
                hiss = np.diff(rng.normal(size=int(0.05 * R)), prepend=0); add(hiss * np.exp(-np.arange(len(hiss)) / R * 90), at + (beat + half) * BEAT, 0.02 if half else 0.011, 0.3)
    swell = np.arange(int(1.5 * R)) / (1.5 * R)  # a breath in before the logo
    add(np.convolve(rng.normal(size=len(swell)), np.ones(12) / 12, "same") * swell ** 3, lift - 1.5, 0.16)
    room_len = int(2.2 * R)
    size = 2 ** int(np.ceil(np.log2(len(out) + room_len)))
    for c in (0, 1):
        room = rng.normal(size=room_len) * np.exp(-np.arange(room_len) / R * 3.2); room = np.convolve(room, np.ones(6) / 6, "same"); room /= np.sqrt((room ** 2).sum())
        out[:, c] += 0.33 * np.fft.irfft(np.fft.rfft(out[:, c], size) * np.fft.rfft(room, size), size)[: len(out)]
    out = out[: int(total * R)]
    out[-int(0.8 * R):] *= np.linspace(1, 0, int(0.8 * R))[:, None]
    return out / abs(out).max()

SILENT = "silent" in sys.argv

def mix(name, total, lines, lift, bed=None):
    voice, talk, captions = np.zeros(int(total * R)), np.zeros(int(total * R)), []
    stamp = lambda t: "%02d:%02d:%02d,%03d" % (t // 3600, t // 60 % 60, t % 60, t * 1000 % 1000)
    for i, (at, file, words_) in enumerate(lines, 1):
        a, r = sf.read(file); a = np.interp(np.arange(0, len(a), r / R), np.arange(len(a)), a)
        first = int(at * R); a = a[: len(voice) - first]
        voice[first:first + len(a)] += a / np.sqrt((a ** 2).mean()) * 0.1; talk[max(0, first - R // 6):first + len(a) + R // 8] = 1
        captions.append(f"{i}\n{stamp(at)} --> {stamp(at + len(a) / R)}\n{words_}\n")
    if SILENT: voice[:] = 0; talk[:] = 0
    k = R // 4; talk = np.cumsum(np.pad(talk, (k, 0))); talk = (talk[k:] - talk[:-k]) / k
    under = music(total, lift, bed) * (0.55 - 0.33 * talk)[:, None]
    both = under + voice[:, None]
    sf.write(work / f"{name}.wav", np.tanh(both), R)
    (work / f"{name}.srt").write_text("\n".join(captions))

ad_words, demo_words = words("ad-script.json"), words("script.json")
A = [(at, work / "ad-audio" / f"{k}.wav", ad_words[k]) for k, at in ad["times"]]
lift = dict(ad["times"])["a6"] - 0.05
shift = ad["finish"] - FADE - START
D = [(at + 0.2 + shift, work / "audio" / f"{k}.wav", demo_words[k]) for k, at in demo["times"] if at >= START]
total = demo["finish"] + shift
with ThreadPoolExecutor() as pool:
    list(pool.map(lambda a: mix(*a), [("steadypaw-ad", ad["finish"], A, lift), ("steadypaw-video", total, A + D, lift, ad["finish"] - 1)]))
# With no voice, the end card must not say "AI voiceover".
COVER = f",drawbox=x=1219:y=590:w=200:h=65:color=0xf3f8fc:t=fill:enable='gte(t,{dict(demo['times'])['end'] - START:.2f})'" if SILENT else ""
probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", work / "screen.mkv"], capture_output=True, text=True, check=True)
lead = float(probe.stdout) - demo["finish"]
frames = ["-framerate", "30", "-i", work / "frames" / "%05d.jpg"]
finish = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-af", "loudnorm=I=-15:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"]
ff = ["ffmpeg", "-y", "-loglevel", "error"]
jobs = [subprocess.Popen(ff + frames + ["-i", work / "steadypaw-ad.wav", "-vf", "scale=out_range=tv,format=yuv420p"] + finish + [work / f"steadypaw-ad{END}.mp4"]),
  subprocess.Popen(ff + frames + ["-ss", f"{lead + START:.3f}", "-i", work / "screen.mkv", "-i", work / "steadypaw-video.wav", "-filter_complex",
    f"[0:v]scale=out_range=tv,format=yuv420p,fps=30,settb=1/30,setsar=1[a];[1:v]scale=1920:1080,format=yuv420p,fps=30,settb=1/30,setsar=1{COVER}[b];[a][b]xfade=duration={FADE}:offset={ad['finish'] - FADE:.3f}[v]",
    "-map", "[v]", "-map", "2:a", "-t", f"{total:.3f}"] + finish + [work / f"steadypaw-video{END}.mp4"])]
assert not any(j.wait() for j in jobs)
print("ad", round(ad["finish"], 1), "full", round(total, 1))
