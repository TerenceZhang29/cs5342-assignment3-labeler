"""Local demo web page for the labeler (offline; it can never emit labels to Bluesky).

Run from the repo root:
    python webapp/server.py            # then open http://127.0.0.1:8000

Endpoints:
    POST /api/label     {"text", "handle", "age_days"} -> label, score, signals, normalized text
    GET  /api/evaluate  ?split=test|dev|all&source=real|synthetic|all -> metrics as JSON
    GET  /api/tests     streams `python -m pytest -q` output as plain text
"""

import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from typing import Dict, List

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import pandas as pd  # noqa: E402
from flask import Flask, Response, jsonify, request, send_from_directory  # noqa: E402

import evaluate as ev  # noqa: E402
from pylabel import PolicyProposalLabeler, PostRecord, config  # noqa: E402
from pylabel.prefilter import normalize  # noqa: E402

INPUT_DIR = os.path.join(ROOT, "labeler-inputs")
DATA_PATH = os.path.join(ROOT, "data.csv")
STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
MAX_TEXT = 3000  # Bluesky posts are 300 graphemes; this only guards the server

app = Flask(__name__, static_folder=None)


# ---------------------------------------------------------------------------------------
# Label one post
# ---------------------------------------------------------------------------------------
def label_text(text: str, handle: str, age_days: float) -> Dict:
    """Score one post with a fresh offline labeler and explain the decision."""
    now = datetime.now(timezone.utc)
    record = PostRecord(text=text, author_handle=handle, author_did=handle,
                        author_created_at=now - timedelta(days=age_days), post_created_at=now)
    labeler = PolicyProposalLabeler(None, INPUT_DIR, expand_links=False)
    decision = labeler.moderate_record(record)

    names = {s.name for s in decision.signals}
    contested = bool(names & config.CONTESTING_SIGNALS)
    norm = normalize(text)
    return {
        "label": decision.labels[0] if decision.labels else config.NO_LABEL,
        "tier": decision.tier,
        "score": round(decision.score, 2),
        "threshold": config.MEDIUM_THRESHOLD + (config.CONTESTED_THRESHOLD_BONUS if contested else 0),
        "contested": contested,
        "contesting": sorted(names & config.CONTESTING_SIGNALS),
        "promotes_airdrop": bool(names & config.AIRDROP_CONTEXT_SIGNALS),
        "signals": [{"name": s.name, "group": s.group, "hard": s.hard, "evidence": s.evidence,
                     "weight": (config.DOWNGRADED_HARD_WEIGHT if s.group != "combo" else 0.0)
                     if (s.hard and contested) else s.weight}
                    for s in decision.signals],
        "normalized": norm.folded if norm.folded != norm.plain else norm.plain,
        "normalized_changed": norm.plain != (text or "").lower().strip()
                              or norm.folded != norm.plain,
    }


@app.post("/api/label")
def api_label():
    body = request.get_json(silent=True) or {}
    text = str(body.get("text", "")).strip()
    if not text:
        return jsonify(error="Type or pick a post to label."), 400
    if len(text) > MAX_TEXT:
        return jsonify(error=f"Posts are limited to {MAX_TEXT} characters here."), 400
    handle = str(body.get("handle") or "someone.bsky.social").strip().lstrip("@")
    try:
        age_days = max(0.0, min(float(body.get("age_days", 400)), 10000.0))
    except (TypeError, ValueError):
        return jsonify(error="Account age must be a number of days."), 400
    return jsonify(label_text(text, handle, age_days))


# ---------------------------------------------------------------------------------------
# Evaluation (same code path as evaluate.py, but nothing is written to results/)
# ---------------------------------------------------------------------------------------
def _per_class(gold: List[str], pred: List[str]) -> List[Dict]:
    rows = []
    for c in ev.CLASSES:
        p, r, f, n = ev.precision_recall_f1(gold, pred, c)
        rows.append({"label": c, "precision": p, "recall": r, "f1": f, "support": n})
    p, r, f, n = ev.precision_recall_f1(ev.to_binary(gold), ev.to_binary(pred), "flagged")
    rows.append({"label": "any label", "precision": p, "recall": r, "f1": f, "support": n})
    return rows


def run_evaluation(split: str, source: str) -> Dict:
    df = ev.load_dataset(DATA_PATH)
    mask = (df["split"] == split) if split != "all" else pd.Series(True, index=df.index)
    if source != "all":
        mask &= df["source"] == source
    sub = df[mask]
    gold = list(sub["expected_label"])

    decisions, latencies, stats = ev.run_labeler(df, INPUT_DIR)
    sub_decisions = [d for d, m in zip(decisions, mask) if m]
    pred = [ev.predicted_label(d) for d in sub_decisions]

    systems = [{"name": "Keyword baseline",
                **ev.summarize(gold, list(df["text"].map(ev.keyword_baseline)[mask]))}]
    for name, groups in ev.ABLATIONS:
        abl, _, _ = ev.run_labeler(df, INPUT_DIR, enabled_groups=groups)
        systems.append({"name": name, **ev.summarize(
            gold, [ev.predicted_label(d) for d, m in zip(abl, mask) if m])})

    lat_ms = sorted(l * 1000 for l, m in zip(latencies, mask) if m)
    errors = [{"id": row["id"], "gold": row["expected_label"], "pred": p,
               "score": round(d.score, 1), "text": row["text"], "reasons": d.reasons}
              for (_, row), d, p in zip(sub.iterrows(), sub_decisions, pred)
              if row["expected_label"] != p]
    summary = ev.summarize(gold, pred)
    return {
        "split": split, "source": source, "n": len(gold),
        "classes": ev.CLASSES,
        "gold_counts": {c: gold.count(c) for c in ev.CLASSES},
        "summary": summary,
        "matrix": ev.confusion_matrix(gold, pred),
        "per_class": _per_class(gold, pred),
        "targets": {"scam_precision": summary["scam_p"], "any_label_recall": summary["flag_r"]},
        "systems": systems,
        "latency_ms": {"mean": sum(lat_ms) / len(lat_ms) if lat_ms else 0.0,
                       "p95": lat_ms[int(0.95 * (len(lat_ms) - 1))] if lat_ms else 0.0},
        "network_calls": stats["network_calls"],
        "errors": errors,
    }


@app.get("/api/evaluate")
def api_evaluate():
    split = request.args.get("split", "test")
    source = request.args.get("source", "real")
    if split not in ("dev", "test", "all") or source not in ("real", "synthetic", "all"):
        return jsonify(error="Unknown split or source."), 400
    return jsonify(run_evaluation(split, source))


# ---------------------------------------------------------------------------------------
# Unit tests, streamed line by line
# ---------------------------------------------------------------------------------------
@app.get("/api/tests")
def api_tests():
    def stream():
        proc = subprocess.Popen([sys.executable, "-m", "pytest", "-q", "--color=no"], cwd=ROOT,
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                                bufsize=1, env={**os.environ, "PYTHONUNBUFFERED": "1"})
        for line in proc.stdout:
            yield line
        yield f"\n[exit code {proc.wait()}]\n"
    return Response(stream(), mimetype="text/plain")


# ---------------------------------------------------------------------------------------
# Static page
# ---------------------------------------------------------------------------------------
@app.get("/")
def index():
    return send_from_directory(STATIC_DIR, "index.html")


@app.get("/<path:path>")
def static_files(path: str):
    return send_from_directory(STATIC_DIR, path)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    print(f"Labeler demo running at http://127.0.0.1:{port}  (offline; never emits labels)")
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True)
