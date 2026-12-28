# SteadyPaw: working rules

- Never commit competition data: no rows, descriptions, photos, PetIDs or RescuerIDs, including in notebooks, logs and tests. Aggregates and model weights are fine.
- Never send automated requests to the live PetFinder.my site.
- External data and pretrained models must have a licence that allows commercial use.
- Neither model predicts donations. Never say or imply that it does, in code, UI or docs.
- Split by story (appeals) or by rescuer plus matching photos (long wait). Never split rows at random.
- Set pass marks before looking at results. Score a holdout once, and record it if it is looked at again.
- The funding ranking must not use anything a rescuer can game: photo count, video count, text or listing count.
- Embed one text at a time. The quantised model gives different answers in batches, and the browser scores singly.
- Label synthetic data and simulated payments wherever they appear.
- Money is whole sen. The ledger is append-only. Every write goes through a database function that checks the role, with a test for each role.
- `web/lib/style.ts` must match `ml/steadypaw/appeal_features.py`, and `private.wait_risk` must match `score_export`. The parity tests check both.
- Plain English, NZ/British spelling.
