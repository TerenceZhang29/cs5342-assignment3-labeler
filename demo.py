"""Live demo for the video: label a few example posts and print the signals behind each decision.

Usage (offline, no Bluesky login needed):
    python demo.py                          # the four built-in examples
    python demo.py "your post text here"    # label any text you type
"""
import sys

from pylabel import PolicyProposalLabeler
from tests.conftest import make_post

# (title, post text, author handle, account age in days)
EXAMPLES = [
    ("Scam: send-to-receive (policy Example 1)",
     "Send 0.1 ETH to 0x52908400098527886E0F7030069857D2E4169EE7 and we return 0.2 ETH.",
     "promo.bsky.social", 3),
    ("Warning that quotes the same words (policy Example 7)",
     "Beware of scammers promising large airdrops if you send them crypto first.",
     "dinosr.bsky.social", 900),
    ("Evasion: leetspeak + Cyrillic homoglyphs",
     "S3nd 0.5 ЕТН, g3t 1 ЕТН b4ck! Limited time!",
     "promo.bsky.social", 2),
    ("Legitimate airdrop from the project's own handle",
     "Our airdrop claim is open now at https://app.uniswap.org",
     "uniswap.org", 900),
]


def show(title: str, text: str, handle: str = "promo.bsky.social", age_days: int = 3) -> None:
    """Label one post with a fresh labeler and print the label, score and signals."""
    labeler = PolicyProposalLabeler(None, "labeler-inputs", expand_links=False)
    decision = labeler.moderate_record(make_post(text, handle=handle, age_days=age_days))
    label = (decision.labels or ["no label"])[0]
    print(f"\n{title}\n  @{handle}: {text}\n  -> {label}  (score {decision.score:.1f})")
    for reason in decision.reasons:
        print(f"     {reason}")


if __name__ == "__main__":
    if len(sys.argv) > 1:
        show("Your post", " ".join(sys.argv[1:]))
    else:
        for example in EXAMPLES:
            show(*example)
