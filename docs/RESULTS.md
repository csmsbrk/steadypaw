# Results

Both models pass the marks set in [PASS_MARKS.md](PASS_MARKS.md). Neither predicts donations. Full figures are in [results/](results/).

## Appeal ranking

2,136 groups of holdout headlines, each tested with the same image (17,929 pairs, 5,140 with a clear winner).

| Method | Correct on clear winners (95% range) | Click rate against a random pick |
|---|---|---|
| Most words | 54.9% (53.1 to 56.7) | +2.8% |
| Style only | 61.5% (59.7 to 63.3) | +4.7% |
| **Embeddings and style** | **73.0% (71.5 to 74.5)** | **+11.3% (10.1 to 12.6)** |

- Across all pairs, including near-ties, it is right 61.8% of the time.
- Animal headlines: 74.2% (68.2 to 80.1), from 87 groups. Giving or helping headlines: 75.1% (71.2 to 79.0), from 251 groups.

**"Too close to call".** The coach names a clear winner only when the top two scores are at least 0.2 apart. That line comes from out-of-fold training stories, not the holdout: it is the first gap at which the higher score really did better in at least two of three pairs. Below it, the coach suggests testing both.

**Same answer in the browser.** All 9,067 holdout headlines were scored in Chromium and compared with the training code. The words were split identically every time, and scores correlate at 0.9996. The two put a pair in a different order 1.1% of the time, only ever when the scores were within 0.05. This compared the two programs and did not score accuracy again. Phones have not been checked yet.

Limits:

- It learned from US news headlines from 2013 to 2015. Clicks on news are not donations to rescues.
- English only.
- The holdout has been scored twice. PASS_MARKS.md explains why.

## Long-wait risk

Chance that a listing is not adopted within 100 days. 14,993 listings, five-fold cross-validation by rescuer and matching photo.

| Method | AUC (95% range) | True long-waiters in the top 10% |
|---|---|---|
| Base rate | 0.500 | 28.0% |
| Oldest first | 0.643 (0.625 to 0.664) | 36.8% |
| Logistic regression, animal facts | 0.729 (0.714 to 0.746) | 61.2% |
| **LightGBM, animal facts** | **0.738 (0.723 to 0.753)** | **63.6% (58.6 to 67.5)** |
| LightGBM, every field (not used) | 0.774 (0.754 to 0.798) | 67.7% |

LightGBM beats logistic regression by 0.009 AUC (0.003 to 0.014). That is small but clear of zero, so the rule set in advance selects it. Average calibration error is 0.007.

**The price of fairness.** Leaving out fields a rescuer could change costs 0.036 AUC (0.017 to 0.053). We accept that, because otherwise a worse listing would move an animal up the queue.

Where it is wrong:

| Slice | Listings | Really waited | Predicted |
|---|---|---|---|
| Rescuers with 1 listing | 3,783 | 43.7% | 32.1% |
| Rescuers with over 20 | 4,359 | 17.7% | 25.8% |
| No photo | 341 | 62.5% | 29.1% |

It underrates animals from one-off rescuers and overrates those from large ones. Listing count would fix this, but a rescuer could game it by splitting accounts. The 10% cap per rescuer limits the effect, and operators should know about it.

**Same answer in the database.** The SQL version matches the training code on 300 made-up animals to within 0.000000001.

Other limits: one platform, historical listings, and an outcome that measures waiting, not need or cost.
