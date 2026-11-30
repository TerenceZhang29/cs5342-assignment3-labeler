"use strict";

const EXAMPLES = [
  { title: "Send-to-receive scam", note: "Policy Example 1",
    text: "Send 0.1 ETH to 0x52908400098527886E0F7030069857D2E4169EE7 and we return 0.2 ETH.",
    handle: "promo.bsky.social", age: 3 },
  { title: "A warning that quotes the same words", note: "Policy Example 7",
    text: "Beware of scammers promising large airdrops if you send them crypto first.",
    handle: "dinosr.bsky.social", age: 900 },
  { title: "Leetspeak and Cyrillic look-alikes", note: "Evasion",
    text: "S3nd 0.5 ЕТН, g3t 1 ЕТН b4ck! Limited time!",
    handle: "promo.bsky.social", age: 2 },
  { title: "Real airdrop from the project itself", note: "Verified source",
    text: "Our airdrop claim is open now at https://app.uniswap.org",
    handle: "uniswap.org", age: 900 },
  { title: "Wallet connect plus urgency", note: "Soft signals only",
    text: "Connect your wallet to claim free tokens before midnight!",
    handle: "promo.bsky.social", age: 3 },
];

const LABEL_TEXT = {
  "crypto-scam": { name: "crypto-scam",
    action: "Warn viewers and queue the post for human takedown review." },
  "unverified-airdrop": { name: "unverified-airdrop",
    action: "The post stays visible and is queued for human review." },
  none: { name: "No label", action: "Nothing is applied and nothing is queued." },
};
const TIER_CLASS = { scam: "scam", review: "review", none: "none", skipped: "skipped" };

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const signed = (x) => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(1);
const human = (name) => name.replace(/_/g, " ");
const pct = (x) => x.toFixed(3);

/* ------------------------------------------------------------------ tabs */
const tabs = [...document.querySelectorAll('[role="tab"]')];
function selectTab(tab) {
  tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
  });
}
tabs.forEach((t, i) => {
  t.addEventListener("click", () => selectTab(t));
  t.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    const next = tabs[(i + d + tabs.length) % tabs.length];
    selectTab(next); next.focus();
  });
});
selectTab(tabs[0]);

/* ------------------------------------------------------------------ label a post */
const READY_STATE = `<div class="empty"><p class="empty-title">Ready to label</p>
  <p>The post is filled in. Press <b>Label post</b> to run the labeler on it.</p></div>`;
const exList = $("#examples");
EXAMPLES.forEach((ex, i) => {
  const li = document.createElement("li");
  li.innerHTML = `<button type="button"><span class="n">${i + 1}</span>` +
    `<span class="t">${esc(ex.title)} <span class="tag">${esc(ex.note)}</span></span>` +
    `<span class="s">${esc(ex.text)}</span></button>`;
  const b = li.querySelector("button");
  b.setAttribute("aria-pressed", "false");
  b.addEventListener("click", () => {
    $("#text").value = ex.text; $("#handle").value = ex.handle; $("#age").value = ex.age;
    markExample(b);
    $("#label-error").hidden = true;
    $("#result").innerHTML = READY_STATE;
    $("#label-btn").focus();
  });
  exList.appendChild(li);
});

function markExample(active) {
  exList.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === active)));
}
["#text", "#handle", "#age"].forEach((s) => $(s).addEventListener("input", () => markExample(null)));

$("#label-form").addEventListener("submit", (e) => { e.preventDefault(); labelPost(); });
$("#text").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); labelPost(); }
});

async function labelPost() {
  const err = $("#label-error"), btn = $("#label-btn");
  err.hidden = true;
  btn.disabled = true; btn.textContent = "Labeling…";
  try {
    const res = await fetch("/api/label", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: $("#text").value, handle: $("#handle").value, age_days: $("#age").value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "The labeler returned an error.");
    renderResult(data);
  } catch (e) {
    err.textContent = e.message.includes("fetch") ?
      "Can't reach the demo server. Is python webapp/server.py still running?" : e.message;
    err.hidden = false;
  } finally {
    btn.disabled = false; btn.textContent = "Label post";
  }
}

function explain(d) {
  const hard = d.signals.filter((s) => s.hard);
  if (d.tier === "skipped") return "Skipped by the prefilter: no link and no crypto term.";
  if (d.label === "crypto-scam") return `Hard indicator, not contested: ${human(hard[0].name)}.`;
  const by = d.contesting.map(human).join(" and ");
  if (d.contested && hard.length) return `“${by}” contests the hard indicator: it only adds +2, and the bar rises from 2 to ${d.threshold}.`;
  if (d.contested) return `“${by}” contests the post, so the bar rises from 2 to ${d.threshold}.`;
  if (d.label === "unverified-airdrop") return `Score reaches ${d.threshold} on a post that promotes an airdrop.`;
  if (d.score >= d.threshold && !d.promotes_airdrop) return "Over the bar, but the post doesn't promote an airdrop or giveaway.";
  return `Score is below the ${d.threshold} bar.`;
}

function meter(d) {
  const span = Math.max(10, Math.ceil(Math.abs(d.score)) + 1);
  const pos = (x) => ((x + span) / (2 * span)) * 100;
  const cls = TIER_CLASS[d.tier] || "none";
  return `<div class="meter">
    <div class="meter-head"><h3>Score</h3><p class="why">${esc(explain(d))}</p></div>
    <div class="track" style="--z:${pos(0)}%" role="img"
         aria-label="Score ${d.score.toFixed(1)}; threshold ${d.threshold}">
      <div class="rail"></div>
      <div class="zone" style="left:${pos(d.threshold)}%"></div>
      <div class="tick zero" style="left:${pos(0)}%"><span>0</span></div>
      <div class="tick" style="left:${pos(d.threshold)}%"><span>bar ${d.threshold}</span></div>
      <div class="needle ${cls}" style="left:${pos(Math.max(-span, Math.min(span, d.score)))}%">
        <b>${signed(d.score)}</b><i></i></div>
    </div></div>`;
}

function highlight(text, evidences) {
  const lower = text.toLowerCase();
  const ranges = [];
  evidences.forEach((ev) => {
    const needle = ev.replace(/\.\.\.$/, "").replace(/^"|"$/g, "").trim().toLowerCase();
    if (needle.length < 3) return;
    let i = lower.indexOf(needle);
    while (i !== -1) { ranges.push([i, i + needle.length]); i = lower.indexOf(needle, i + needle.length); }
  });
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  ranges.forEach((r) => {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else merged.push([...r]);
  });
  let out = "", at = 0;
  merged.forEach(([a, b]) => { out += esc(text.slice(at, a)) + `<mark>${esc(text.slice(a, b))}</mark>`; at = b; });
  return out + esc(text.slice(at));
}

function renderResult(d) {
  const info = LABEL_TEXT[d.label] || LABEL_TEXT.none;
  const cls = TIER_CLASS[d.tier] || "none";
  const rows = d.signals.map((s) => {
    const wcls = s.weight > 0 ? "pos" : s.weight < 0 ? "neg" : "zero";
    const tags = [
      s.hard ? `<span class="tag hard">hard</span>` : "",
      s.hard && d.contested ? `<span class="tag contested">contested</span>` : "",
      d.contesting.includes(s.name) ? `<span class="tag contested">raises bar</span>` : "",
      `<span class="tag ${s.group === "counter" ? "counter" : ""}">${esc(s.group)}</span>`,
    ].join("");
    return `<tr><td class="w ${wcls}">${signed(s.weight)}</td>
      <td><span class="nm">${esc(human(s.name))}</span>${tags}
      ${s.evidence ? `<div class="ev">“${esc(s.evidence)}”</div>` : ""}</td></tr>`;
  }).join("");
  const handle = $("#handle").value.replace(/^@/, "") || "someone.bsky.social";

  $("#result").innerHTML = `<div class="fade-in">
    <div class="verdict ${cls}">
      <p class="who">@${esc(handle)} · account ${esc($("#age").value || 0)} days old</p>
      <p class="lab">${esc(info.name)}</p>
      <p class="action">${esc(d.tier === "skipped" ? "Dropped by the cheap prefilter before scoring." : info.action)}</p>
    </div>
    ${meter(d)}
    <div class="block"><h3>Signals behind the decision</h3>
      ${rows ? `<table class="signals"><tbody>${rows}</tbody></table>`
             : `<p class="nosignals">No signals fired.</p>`}
    </div>
    <div class="block"><h3>What the labeler read</h3>
      <p class="readtext">${highlight(d.normalized, d.signals.map((s) => s.evidence || ""))}</p>
      <p class="readnote">Text after normalization: lowercased, leetspeak and look-alike letters undone, invisible characters removed. Highlights mark matched evidence.</p>
    </div></div>`;
}

/* ------------------------------------------------------------------ evaluation */
$("#eval-form").addEventListener("submit", (e) => { e.preventDefault(); runEval(); });

async function runEval() {
  const form = new FormData($("#eval-form"));
  const split = form.get("split"), source = form.get("source");
  const btn = $("#eval-btn"), out = $("#eval-out");
  btn.disabled = true; btn.textContent = "Running…";
  out.innerHTML = `<div class="loading"><span class="spinner" aria-hidden="true"></span>
    Scoring every post in data.csv, then the baseline and four ablations…</div>`;
  try {
    const res = await fetch(`/api/evaluate?split=${split}&source=${source}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Evaluation failed.");
    renderEval(data);
  } catch (e) {
    out.innerHTML = `<p class="form-error">${esc(e.message.includes("fetch") ?
      "Can't reach the demo server. Is python webapp/server.py still running?" : e.message)}</p>`;
  } finally {
    btn.disabled = false; btn.textContent = "Run evaluation";
  }
}

const SPLIT_NAME = { test: "held-out test", dev: "dev", all: "all" };
const SOURCE_NAME = { real: "real Bluesky posts", synthetic: "synthetic posts", all: "posts" };
const SYSTEM_NAME = {
  "text only": "Text signals only", "text + counter": "+ counter-signals",
  "text + counter + link": "+ link signals", "+ account": "+ account signals",
  "full (+ behavior)": "Full labeler (v2)",
};

function renderEval(d) {
  const s = d.summary;
  const target = (v, goal) => `<span class="tgt ${v >= goal ? "met" : "miss"}">target ≥ ${goal.toFixed(2)} · ${v >= goal ? "met" : "not met"}</span>`;
  const maxCell = Math.max(...d.classes.flatMap((g) => d.classes.map((p) => d.matrix[g][p])), 1);
  const short = { "crypto-scam": "scam", "unverified-airdrop": "airdrop", none: "none" };
  const cell = (g, p) => {
    const v = d.matrix[g][p], a = v / maxCell;
    const base = g === p ? "47,102,144" : "184,74,23";
    const fg = a > 0.55 ? "#fff" : "var(--ink)";
    return `<td style="background:rgba(${base},${v ? 0.12 + 0.78 * a : 0.04});color:${fg}">${v}</td>`;
  };
  const matrix = `<table class="matrix" aria-label="Confusion matrix">
    <tr><th></th><th colspan="3" class="axis">predicted →</th></tr>
    <tr><th class="axis rowh">gold ↓</th>${d.classes.map((c) => `<th>${short[c]}</th>`).join("")}</tr>
    ${d.classes.map((g) => `<tr><th class="rowh">${short[g]}</th>${d.classes.map((p) => cell(g, p)).join("")}</tr>`).join("")}
  </table>`;
  const perClass = `<table class="per-class"><thead><tr><th>Label</th><th>Precision</th><th>Recall</th><th>F1</th><th>Posts</th></tr></thead><tbody>
    ${d.per_class.map((r) => `<tr><td>${esc(r.label)}</td><td>${pct(r.precision)}</td><td>${pct(r.recall)}</td><td>${pct(r.f1)}</td><td>${r.support}</td></tr>`).join("")}
  </tbody></table>`;
  const bars = d.systems.map((sys, i) => {
    const kind = i === 0 ? "base" : i === d.systems.length - 1 ? "full" : "";
    return `<div class="bar ${kind}"><span class="bn">${esc(SYSTEM_NAME[sys.name] || sys.name)}</span>
      <span class="bt"><span class="bf" style="display:block;width:${(sys.accuracy * 100).toFixed(1)}%"></span></span>
      <span class="bv">${sys.accuracy.toFixed(2)}</span></div>`;
  }).join("");
  const errs = d.errors.map((e) => `<div class="err"><span class="id">${esc(e.id)}</span>
      <span class="gp">gold <b>${esc(e.gold)}</b> → predicted <b>${esc(e.pred)}</b> · score ${signed(e.score)}</span>
      <p class="tx">${esc(e.text.length > 220 ? e.text.slice(0, 220) + "…" : e.text)}</p>
      <p class="rs">${esc(e.reasons.join("; ") || "no signals")}</p></div>`).join("");

  $("#eval-out").innerHTML = `<div class="fade-in">
    <dl class="scoreline">
      <div><dt>Accuracy</dt><dd>${pct(s.accuracy)}</dd><span class="tgt">macro F1 ${pct(s.macro_f1)}</span></div>
      <div><dt>crypto-scam precision</dt><dd>${pct(s.scam_p)}</dd>${target(s.scam_p, 0.9)}</div>
      <div><dt>Harmful posts that get any label</dt><dd>${pct(s.flag_r)}</dd>${target(s.flag_r, 0.8)}</div>
      <div><dt>crypto-scam recall</dt><dd>${pct(s.scam_r)}</dd><span class="tgt">${d.gold_counts["crypto-scam"]} scams in this set</span></div>
    </dl>
    <p class="subhead">${d.n} ${SOURCE_NAME[d.source]}, ${SPLIT_NAME[d.split]} split · gold: ${d.gold_counts["crypto-scam"]} crypto-scam, ${d.gold_counts["unverified-airdrop"]} unverified-airdrop, ${d.gold_counts.none} none</p>
    <div class="eval-grid">
      <div class="block"><h3>Confusion matrix</h3>${matrix}${perClass}</div>
      <div class="block"><h3>Accuracy as signal groups are added</h3><div class="bars">${bars}</div>
        <p class="costs">Keyword baseline = flag every post with a crypto-promotion keyword, the approach our policy rejected.
        Mean ${d.latency_ms.mean.toFixed(2)} ms per post, p95 ${d.latency_ms.p95.toFixed(2)} ms, ${d.network_calls} network calls.</p></div>
    </div>
    <details class="errors"><summary>Every mistake, with the signals that caused it<span>${d.errors.length} posts</span></summary>${errs || "<p>No mistakes on this split.</p>"}</details>
  </div>`;
}

/* ------------------------------------------------------------------ unit tests */
$("#tests-btn").addEventListener("click", runTests);

async function runTests() {
  const btn = $("#tests-btn"), con = $("#console"), sum = $("#tests-summary");
  btn.disabled = true; btn.textContent = "Running…";
  sum.innerHTML = ""; con.textContent = "$ python -m pytest -q\n";
  let all = "";
  try {
    const res = await fetch("/api/tests");
    const reader = res.body.getReader(), dec = new TextDecoder();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      all += dec.decode(value, { stream: true });
      con.innerHTML = "$ python -m pytest -q\n" + esc(all)
        .replace(/(\d+ passed[^\n]*)/g, '<span class="pass">$1</span>')
        .replace(/(\d+ failed[^\n]*|FAILED[^\n]*)/g, '<span class="fail">$1</span>');
      con.scrollTop = con.scrollHeight;
    }
    const passed = all.match(/(\d+) passed/), failed = all.match(/(\d+) failed/), secs = all.match(/in ([\d.]+)s/);
    const ok = passed && !failed && /exit code 0/.test(all);
    sum.innerHTML = `<p class="big ${ok ? "ok" : "bad"}">${ok
      ? `All ${passed[1]} tests passed${secs ? ` in ${secs[1]} s` : ""}`
      : `${failed ? failed[1] : "Some"} tests failed`}</p>`;
  } catch (e) {
    sum.innerHTML = `<p class="form-error">Can't reach the demo server. Is python webapp/server.py still running?</p>`;
  } finally {
    btn.disabled = false; btn.textContent = "Run unit tests";
  }
}
