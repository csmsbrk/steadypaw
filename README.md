# SteadyPaw

A monthly care fund for rescue animals likely to wait longest for a home, with an appeal coach that helps rescuers ask for support well.

Entry for the Kaggle hackathon [PetFinder.my - AI Fur Good](https://www.kaggle.com/competitions/petfinder-ai-fur-good). It is a contest entry, not an official PetFinder.my service.

## Status

Model stage. There is no website yet. Results are in [docs/RESULTS.md](docs/RESULTS.md), and the scope is in [docs/SPEC.md](docs/SPEC.md).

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

The download is about 3.2 GB, mostly photos, which are used only to find duplicates.

## Credits

- Pet data: PetFinder.my, through the Kaggle competition. It is not redistributed here.
- Headline tests: Upworthy Research Archive (Matias, Munger, Le Quere and Ebersole, 2021), CC BY 4.0.
- Language model: all-MiniLM-L6-v2, Apache 2.0.
- Word sentiment list: VADER (C.J. Hutto), MIT.

Code is licensed under [Apache 2.0](LICENSE).
