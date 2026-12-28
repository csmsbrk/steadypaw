# Demo video

1. `voice.py` speaks each line of `script.json` with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0).
2. `record.mjs` drives a local copy of the app and records the screen, holding each step until its line has finished. It can't use the live site, because the bot check blocks automated visitors.
3. `build.py` joins the picture and voice, and writes the captions.

The app needs the local database and must be served at `127.0.0.1:3066`, with `stage.html` beside it and the two fonts in `fonts/`. The chart figures are read from `docs/results`.

The video isn't kept in the repo. `docs/submission/captions.srt` holds the captions for YouTube.
