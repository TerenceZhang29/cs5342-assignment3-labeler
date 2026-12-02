# Video script: Parts 3–5 (technical overview, testing, live demo)

Target: about 4 minutes (the same words are in each slide’s presenter notes) of the ~10-minute video, spoken at roughly 140 words a minute.
Speaker for all three parts: Terence Zhang. (Every team member must speak, so the other parts belong to Lucas, Ziqiao and Lillian.)

| Part | Slides | Time | Speaker |
|---|---|---|---|
| 3. Technical overview | cover, 3.1–3.2 | ~1:10 | Terence Zhang |
| 4. Testing and evaluation | divider, 4.1–4.3 | ~1:25 | Terence Zhang |
| 5. Live demo | demo web page | ~1:30 | Terence Zhang |

---

## Part 3: Technical overview (~1:10)

**[Slide: cover]** (~5 s)

> Now let’s look at what happens to a post inside our labeler.

**[Slide 3.1: pipeline]** (~30 s)

> Every post goes through four stages. First we normalize the text, undoing the leetspeak, look-alike letters and hidden characters scammers use to dodge filters. Then we score it with weighted signals: what the text says, where its links go, who posted it, and counter-signals that push the score back down. Finally a router picks one of two labels, or none, and logs every signal behind the decision so a moderator can see why.

**[Slide 3.2: routing]** (~35 s)

> Routing has two tiers. A hard indicator, like “send crypto and get double back” or a known phishing domain, gives **crypto-scam**, which warns users and queues the post for takedown review. Softer signals, like urgency or “connect your wallet”, add up to a score, and a score of 2 on a post that promotes an airdrop gives **unverified-airdrop**, which stays visible and goes to review.
>
> Context can overrule. These two posts share the same words. The scam scores 7.5; the warning’s counter-signals take it to minus 7, so no label. That’s why we didn’t just block crypto keywords.

---

## Part 4: Testing and evaluation (~1:25)

**[Slide: testing divider]** (~10 s)

> So how do we know it works? We built 340 labeled posts, tuned only on a dev split, and scored once on a held-out test split.

**[Slide 4.1: dataset]** (~25 s)

> 168 are real Bluesky posts found through search, which show the true balance: most crypto talk isn’t a scam. 172 are synthetic posts that stress-test cases real data rarely shows, like homoglyph evasion and satire. One limitation: the real posts were labeled by a single AI annotator, so a human check is our first next step.

**[Slide 4.2: results]** (~30 s)

> On the held-out real posts we reach 72% accuracy, against 32% for a keyword baseline. When we say crypto-scam we’re right 91% of the time, meeting our 90% target. Recall falls short: 75% of harmful posts get a label, against a target of 80%, and most errors are news and exchange promos on the softer tier, which never hides content.

**[Slide 4.3: ablation]** (~20 s)

> Link signals add the most; they take scam precision from 50 to 91%. And it’s cheap: about a millisecond per post, with no network calls. Now let me show it running.

---

## Part 5: Live demo (~1:30) · demo web page

**Before recording**
- In the repo root: `source .venv/bin/activate`, then `python webapp/server.py`, and open http://127.0.0.1:8000. Zoom the browser so text reads well on video.
- Do one dry run of each tab so nothing is slow the first time.
- The page is offline and cannot emit labels. Don’t use `run_labeler.py --emit_labels` on camera.

**Step 1: Unit tests tab** (~15 s). Click **Run unit tests**.

> First, our 102 unit tests, including every example from our policy. They all pass in about a second.

**Step 2: Evaluation tab** (~25 s). Leave **Test (held out)** and **Real** selected; click **Run evaluation**.

> This reruns the full evaluation on the 111 held-out real posts, live. 0.721 accuracy, scam precision 0.909, target met. And every mistake is listed with the signals that caused it, which is how we decided what to fix.

Point at the scoreline, then open **Every mistake** for a second.

**Step 3: Label a post tab** (~50 s). For each example: click it to fill the post, then press **Label post**.

1. **Send-to-receive scam** → crypto-scam, 7.5.
   > A hard indicator plus a brand-new account.
2. **A warning that quotes the same words** → no label, −7.
   > Same words, but the scam-warning signal raises the bar to 5 and pulls the score below zero.
3. **Leetspeak and Cyrillic look-alikes** → crypto-scam.
   > Look at “what the labeler read”: normalization undoes the disguise.
4. Type your own, to show it isn’t scripted: `Connect your wallet to claim free tokens before midnight!`
   > No single scam indicator, but wallet connect, urgency and a giveaway add up to 6.5: unverified-airdrop. It stays visible and goes to review.

Hand over to the ethics section.

---

### Numbers used above (all from the current v2 code)
- Real test (111): accuracy 0.721; crypto-scam P 0.909, R 1.000; any-label recall 0.750. Keyword baseline 0.324; v1.1 0.559.
- Excluding the one scam campaign: real test accuracy 0.699, crypto-scam 2/3 precision, 2/2 recall. (8 of the 10 real test scams come from one campaign, so real scam recall is optimistic; say this if asked.)
- Synthetic test (113): accuracy 0.938; crypto-scam P 1.000, R 0.867.
- Real-test errors: 22 false positives (one of them a crypto-scam, r311), 9 false negatives.
- Ablation (real test accuracy): text 0.64 → + counter 0.71 → + links 0.74 → + account 0.72. Scam precision goes from 0.50 to 0.91 once link signals are added.
- Cost: about 1 ms per post (p95 about 2 ms), ~20 MB peak to load, 0 network calls offline.
- Unit tests: 102.
