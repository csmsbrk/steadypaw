# Pass marks

Written before the results they judge.

## Appeal ranking (set before the feasibility holdout was scored)

On the holdout, with 95% ranges from resampling whole stories:

1. Accuracy on clear winners has a lower bound above 55%.
2. It beats the best simple rule, with the range of the difference above zero.
3. Following it lifts click rate by at least 3% over a random pick, with the range above zero.

The holdout has now been scored twice: once in the feasibility test, and once when that code was rewritten to embed one text at a time, as the browser does. No setting was changed between the two.

## Long-wait risk (set before any model was run)

Five-fold cross-validation, repeated with three fold seeds. Rescuers are kept whole, and rescuers who share a matching profile photo are kept together. Ranges resample those groups. Model settings are fixed in advance and not tuned.

1. AUC beats oldest first, with the range of the difference above zero.
2. More true long-waiters in the top 10% than oldest first, with the range of the difference above zero.
3. Average calibration error is below 0.03.
4. LightGBM is used only if its AUC beats logistic regression with the range above zero. Otherwise logistic regression is used.

The funding model may use only facts about the animal. Photo count, video count, text, name, fee and listing count are left out because a rescuer can change them to move up the queue. A second model with every field shows what that choice costs.
