# SteadyPaw: Monthly Care for Long-Waiting Rescue Animals

**A shared fund that puts animals likely to wait longest first, and a coach that helps rescuers write better appeals.**

[Live demo](https://steadypaw-2d2.pages.dev) | [Notebook](TODO) | [Code](https://github.com/csmsbrk/steadypaw) | [Video](TODO)

## The problem

Most individual rescuers pay for care themselves, and some owe money to vets, according to the [host](https://www.kaggle.com/competitions/petfinder-ai-fur-good/discussion/765979). The bills last as long as the wait. In the starter data, 28% of animals still had no home after 100 days.

One-off appeals suit emergencies. A long wait needs steady money, and it needs to reach the animals that are easiest to overlook.

## What SteadyPaw does

- **Supporters** give a small regular amount to a shared fund, RM15 a month by default. They see the fee before they give, and an open ledger shows where the money went.
- **Rescuers** write a few versions of an appeal, and the coach ranks them. They claim real costs with a photo of the bill.
- **Operators**, such as PetFinder.my or a shelter, get a short review queue. Animals likely to wait longest come first. Nothing is paid until a person approves it.

To try it, open the demo and use "View as" to switch between the three roles. Each visitor gets a private fund, so you can't break anything for anyone else. The animals, people and payments are made up.

## Who pays, and how money reaches rescuers

1. A supporter gives by card. The payment company takes its fee.
2. The gift goes into an account held by whoever runs the fund. SteadyPaw records the money but never holds it.
3. A rescuer claims a cost. To qualify, the rescuer must be verified and must have confirmed within 14 days that the animal is still in their care.
4. Each month, the database ranks the claims and suggests how to share the fund.
5. An operator approves each payment, to the vet where possible. It then appears in the ledger.

**What is simulated:** card payments, payouts and rescuer verification. Repeat charges aren't built yet, so a regular gift records its first payment and its next date. Malaysian providers already sell automatic card payments, which would replace the simulated step.

## Model 1: the appeal coach

**Data.** The [Upworthy Research Archive](https://upworthy.natematias.com/about-the-archive) holds 32,487 randomised headline tests. Visitors were randomly shown different headlines for the same story, so the wording caused the difference in clicks. That is much stronger evidence than comparing appeals that differ in every other way.

**Method.** A small language model turns each headline into numbers, and 21 style measures are added. A ridge regression learns which differences within the same test win more clicks.

**Results** on 2,136 groups of unseen headlines, with 95% ranges:

| Method | Right on clear winners | Clicks against a random pick |
|---|---|---|
| Most words | 54.9% | +2.8% |
| Style only | 61.5% | +4.7% |
| **SteadyPaw** | **73.0% (71.5 to 74.5)** | **+11.3% (10.1 to 12.6)** |

It scored 74% on animal headlines and 75% on headlines about giving or helping. Those groups are smaller.

**Knowing when to stay quiet.** Across all pairs, including near-ties, it's right only 62% of the time. So when two versions score closely, the coach says "too close to call" and suggests publishing both. Supporters are then split evenly, and the app names no winner until 7,600 people have seen each version. In a simulation, checking early and stopping at the first "win" named a false winner 24% of the time, against 5% when waiting.

**It doesn't predict donations.** It learned from US news headlines, in English, and a click isn't a gift. The coach says so on screen. It also never writes appeals. The rescuer does, and must confirm every word is true.

## Model 2: who is likely to wait longest

**Data.** 14,993 PetFinder.my listings from the starter data.

**Method.** LightGBM predicts whether an animal will wait more than 100 days. Rescuers, and any who share a matching profile photo, stay on one side of the split. Otherwise the model could learn to recognise rescuers instead of animals.

| Method | AUC | Long-waiters in the top 10% |
|---|---|---|
| Any listing | 0.500 | 28.0% |
| Oldest first | 0.643 | 36.8% |
| Logistic regression | 0.729 | 61.2% |
| **LightGBM** | **0.738 (0.723 to 0.753)** | **63.6% (58.6 to 67.5)** |

**A choice that costs accuracy.** Animals with no photos wait longest: 62% wait over 100 days. A fund that used this would pay rescuers to delete photos. So the model sees only facts about the animal, such as age, breed and health. Leaving out everything a rescuer could change costs 0.036 AUC, and I accept that.

**Where it's wrong.** It underrates animals from one-off rescuers: 43.7% waited, but it predicted 32.1%. The app limits each rescuer to 10% of a month's fund unless money would go unspent, and a person makes the final decision.

For both models, the pass marks were written down before the results they judge. The coach's holdout was scored twice, once before and once after a rewrite to match the browser, with no settings changed.

## From notebook to live app

The notebook exports the same files the app uses. The coach runs in the visitor's browser, so drafts stay on their device until they're published. The long-wait model runs inside the database, because a rescuer could fake a score calculated in their own browser.

I checked that both match the notebook. On 9,067 headlines, browser and training scores had a 0.9996 correlation. The database version matched on 300 made-up animals.

If the language model can't load, the coach falls back to a rough guide and says so.

## Preventing abuse

- Cloudflare Turnstile checks new visitors, and the database limits gifts, new animals and claims.
- Receipts that look like earlier ones are flagged for the operator.
- Ledger entries can only be added, never changed.
- Every action is checked in the database against the person's role.

## Costs and funds raised

There's no public PetFinder.my donation data, so these are planning assumptions, not forecasts. Per 1,000 monthly users:

| | Low | Base | High |
|---|---|---|---|
| Share giving each month | 0.5% | 1% | 2% |
| Monthly gift | RM10 | RM15 | RM20 |
| Raised | RM50 | RM150 | RM400 |
| Payment fees | RM7 | RM16 | RM34 |
| **Left for care** | **RM43** | **RM134** | **RM366** |
| Inference cost | RM0 | RM0 | RM0 |
| Hosting, on free plans | RM0 | RM0 | RM0 |

For comparison, 1.6% of visitors to US nonprofit websites gave in 2025 ([M+R Benchmarks](https://mrbenchmarks.com/website-performance/)). Fees use [Billplz's](https://www.billplz.com/pricing) published rate of 2.3% plus RM1.25.

Fixed fees hurt small gifts, so SteadyPaw offers quarterly billing first. That cuts the fee on RM15 a month from 10.6% to 5.1%.

Outgrowing the free plan costs US$25 a month, or about RM100. Eight RM15 monthly givers cover it. At 10,000 users, that's about RM10 per 1,000 users, against RM134 left for care.

## Limits and next steps

- I haven't shown that better clicks lead to more gifts. The built-in split test is how to find out.
- **TODO: friends test.** At least 20 people choose between pairs of truthful pet appeals. Add the result here, whatever it shows.
- The coach needs Malay and Chinese training data to serve Malaysian rescuers properly.
- The first comparison downloads about 38 MB, so it's best on Wi-Fi.
- A real launch needs a payment provider, checks on rescuers, and an organisation to hold the money.

## Credits

Starter data from PetFinder.my. Upworthy Research Archive by Matias, Munger, Le Quere and Ebersole (2021), CC BY 4.0. all-MiniLM-L6-v2, Apache 2.0. VADER word list by C.J. Hutto, MIT. SteadyPaw is a contest entry, not an official PetFinder.my service.
