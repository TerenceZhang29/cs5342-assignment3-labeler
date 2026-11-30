# Video script: Parts 3–5 (technical overview, testing, live demo)

Target: about 6½ minutes of the ~10-minute video, spoken at roughly 140 words a minute.
Speaker for all three parts: Terence Zhang. (Every team member must speak, so the other parts belong to Lucas, Ziqiao and Lillian.)

| Part | Slides | Time | Speaker |
|---|---|---|---|
| 3. Technical overview | 3.0–3.4 | ~2:15 | Terence Zhang |
| 4. Testing and evaluation | 4.0–4.6 | ~2:30 | Terence Zhang |
| 5. Live demo | screen recording | ~2:00 | Terence Zhang |

---

## Part 3: Technical overview (~2:15) · Terence Zhang

**[Slide: cover, "How the labeler works"]** (~10 s)

> So that’s the policy. Now let’s look at what actually happens to a post once it reaches our labeler.

**[Slide 3.1: pipeline]** (~40 s)

> Every post goes through four stages. First we ingest it, either from a row of our dataset or a live Bluesky link.
>
> Second, we normalize the text. Scammers dodge keyword filters with leetspeak, Cyrillic letters that look like Latin ones, invisible characters, or spaced-out words, so we undo all of that before we look for anything. Posts with no link and no crypto term are skipped right here, which keeps the labeler cheap.
>
> Third, we score the post using four families of signals: what the text says, where its links go, who posted it, and counter-signals that push the score back down.
>
> Finally, a router turns the signals into one of two labels, or no label. Every decision is logged with the exact signals behind it, so a moderator, or the person who posted, can see why.

**[Slide 3.2: three kinds of signal]** (~35 s)

> The signals come in three kinds. Hard indicators are the things our policy defines as a scam on their own: “send me crypto and I’ll send back double”, asking for a seed phrase, charging a fee to unlock a prize, or linking to one of the 119,000 phishing domains on MetaMask’s public blocklist.
>
> Soft signals are things legitimate airdrops also do: urgency, “connect your wallet”, a new account. None of them can trigger a label alone; they add up to a score.
>
> And counter-signals push back: scam warnings, “nothing to claim”, news framing, satire, or a post coming from the project’s own verified domain.

**[Slide 3.3: routing]** (~35 s)

> Routing has two tiers. An uncontested hard indicator gives the **crypto-scam** label, which warns users and queues the post for human takedown review. A score of 2 or more on a post that really promotes an airdrop gives **unverified-airdrop**, which stays visible and is only queued for review.
>
> The key idea is that context can overrule. These two posts use the same words, “send crypto”. The first is a scam and scores 7.5. The second is a warning, and its counter-signals take it to minus 7, so no label. That’s why we didn’t just block crypto keywords.

**[Slide 3.4: design choices]** (~20 s)

> Four choices came straight from our policy. We used rules instead of an LLM, so every decision is explainable, free and under a millisecond. We named labels for what we can actually tell: “unverified”, not “fraud”. We never act on accounts automatically; impersonation only creates a referral for a human. And “this is not a scam!” counts as suspicious, not reassuring.

---

## Part 4: Testing and evaluation (~2:30) · Terence Zhang

**[Slide 4.0: divider]** (~10 s)

> To know whether this works, we built a dataset of 340 labeled posts, tuned only on a dev split, and scored once on a held-out test split.

**[Slide 4.1: dataset]** (~30 s)

> 168 posts are real. We searched Bluesky for airdrop and giveaway terms, got 584 candidates, and kept every post our earlier version flagged, a random sample of the rest, and one full scam campaign. Real posts show the true balance: most crypto talk isn’t a scam.
>
> The other 172 are synthetic posts we wrote to stress-test 36 categories real data rarely shows, like homoglyph evasion, look-alike domains, satire and non-crypto giveaways. We store the post text, so results stay reproducible even if posts get deleted.

**[Slide 4.2: ground truth]** (~25 s)

> Labels follow a written rubric built from the policy, and the annotation sheet hides the labeler’s output so it can’t bias the labels. One limitation we want to be upfront about: the real posts were labeled by a single annotator, an AI assistant, so we have no agreement score yet. A human spot-check is our first next step, and the tooling for it is already in the repo.

*(If your team does the human check before recording, replace this paragraph with the agreement result.)*

**[Slide 4.3: two layers of tests]** (~25 s)

> We test in two layers. 102 unit tests check each rule, including all seven examples from our policy and a regression test for every change in version 2. Then an evaluation script runs the full labeler offline, compares it with a keyword baseline, which is the approach our policy rejected, and switches signal groups off one at a time to see what each one contributes. Graders can rerun all of it without a Bluesky account.

**[Slide 4.4: results]** (~30 s)

> On the held-out real posts, the final version reaches 72% accuracy, up from 32% for the keyword baseline and 56% for our first version. Most importantly, when we say crypto-scam we’re right 91% of the time, which meets our policy’s target of 90%.
>
> Recall is where we fall short: 75% of harmful real posts get a label, against a target of 80%. And the scam recall of 100% is optimistic, because 8 of the 10 real scams in the test set come from one campaign.

**[Slide 4.5: errors]** (~20 s)

> Almost all our mistakes are on the softer tier, which never hides content. The false positives are mostly news, exchange promos and casino spam that mention airdrops with a link. The misses are mostly bare titles with a shortened link and almost no text.

**[Slide 4.6: ablation and cost]** (~20 s)

> Link signals give the biggest jump; they’re what takes real scam precision from 50 to 91%. Account signals help on synthetic posts but slightly hurt on real ones, so we’ll test removing them. And it’s cheap: about a millisecond a post, 20 megabytes of memory, and no network calls offline.

---

## Part 5: Live demo (~2:00) · Terence Zhang

**Before recording**
- Open a terminal in the repo root, run `source .venv/bin/activate`, and make the font large.
- Do one dry run so nothing is slow the first time.
- **Never add `--emit_labels`** to any command on camera; that publishes real labels to Bluesky.
- `evaluate.py` rewrites files in `results/`. After recording, run `git checkout -- results/` to restore them.

**Step 1: unit tests** (~20 s)

```bash
python -m pytest -q
```

> First, our unit tests. 102 tests, including every example from our policy, and they all pass in about a second.

Point at `102 passed`.

**Step 2: the evaluation on held-out real posts** (~45 s)

```bash
python evaluate.py --split test --source real --show-errors
```

> Now the full evaluation on the 111 real test posts. It runs offline in a few seconds.

Scroll and point at, in order:
1. **Accuracy 0.721** and the confusion matrix: “All 10 scams caught; one legitimate post wrongly called a scam.”
2. **crypto-scam precision 0.909**: “That’s our precision target, met.”
3. **The baseline row, 0.324**: “The keyword approach we rejected.”
4. **One error under `## Errors`**: “For every mistake it shows the signals that caused it, which is how we decided what to fix.”

**Step 3: label posts live** (~45 s)

```bash
python demo.py
```

> Now let’s label some posts live.

Point at each result as it prints:
1. **Send-to-receive scam → crypto-scam, 7.5**: “A hard indicator plus a brand-new account.”
2. **The warning → no label, −7**: “Same words, but the warning signals win.”
3. **Leetspeak and Cyrillic letters → crypto-scam**: “Normalization undoes the disguise.”
4. **Uniswap’s own handle → no label**: “A real airdrop from the project’s verified domain isn’t labeled.”

Then type one live, to show it isn’t scripted:

```bash
python demo.py "Connect your wallet to claim free tokens before midnight!"
```

> And this one gets unverified-airdrop: no single scam indicator, but wallet connect, urgency and a giveaway add up to 6.5. It stays visible and goes to review.

Hand over to the ethics section.

---

### Numbers used above (all from the current v2 code)
- Real test (111): accuracy 0.721; crypto-scam P 0.909, R 1.000; any-label recall 0.750. Keyword baseline 0.324; v1.1 0.559.
- Excluding the one scam campaign: real test accuracy 0.699, crypto-scam 2/3 precision, 2/2 recall.
- Synthetic test (113): accuracy 0.938; crypto-scam P 1.000, R 0.867.
- Real-test errors: 22 false positives (one of them a crypto-scam, r311), 9 false negatives.
- Ablation (real test accuracy): text 0.64 → + counter 0.71 → + links 0.74 → + account 0.72. Scam precision goes from 0.50 to 0.91 once link signals are added.
- Cost: about 1 ms per post (p95 under 2 ms), ~20 MB peak to load, 0 network calls offline.
