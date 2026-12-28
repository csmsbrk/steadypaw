# SteadyPaw

A monthly care fund for rescue animals likely to wait longest for a home, with an appeal coach that helps rescuers ask for support well.

Entry for the Kaggle hackathon [PetFinder.my - AI Fur Good](https://www.kaggle.com/competitions/petfinder-ai-fur-good). It is a contest entry, not an official PetFinder.my service.

## Status

The demo is live at [steadypaw-2d2.pages.dev](https://steadypaw-2d2.pages.dev). Every animal, person and payment in it is made up. Results are in [docs/RESULTS.md](docs/RESULTS.md), and the scope is in [docs/SPEC.md](docs/SPEC.md).

## Run the app

You need Node 22 and Docker.

```bash
cd web && npm install
```

```bash
cd web && npx supabase start --workdir ..
```

Copy `web/.env.example` to `web/.env.local` and add the publishable key that the last command printed.

```bash
cd web && npm run dev
```

Checks, with Supabase running:

```bash
cd web && npm run typecheck && npm test
```

```bash
cd web && npm run build && npm run e2e
```

## Reproduce the models

You need Python 3.13, a Kaggle API token, and to have joined the competition.

```bash
python -m venv .venv
```

```bash
.venv/bin/pip install -r ml/requirements.txt
```

```bash
KAGGLE_API_TOKEN=your-token ml/scripts/fetch_data.sh
```

```bash
cd ml && ../.venv/bin/python -m pytest -q
```

```bash
cd ml && ../.venv/bin/python -m steadypaw.train_appeal
```

```bash
cd ml && ../.venv/bin/python -m steadypaw.train_longwait
```

```bash
.venv/bin/python ml/scripts/make_model_migration.py
```

The Kaggle notebook is built from the same modules:

```bash
.venv/bin/python ml/scripts/make_notebook.py
```

`make_model_migration.py` writes the long-wait model into a database migration. The download is about 3.2 GB, mostly photos, which are used only to find duplicates.

## Credits

- Pet data: PetFinder.my, through the Kaggle competition. It is not redistributed here.
- Headline tests: Upworthy Research Archive (Matias, Munger, Le Quere and Ebersole, 2021), CC BY 4.0.
- Language model: all-MiniLM-L6-v2, Apache 2.0. An unmodified copy is in [models/minilm](models/minilm).
- Word sentiment list: VADER (C.J. Hutto), MIT.

Code is licensed under [Apache 2.0](LICENSE).
