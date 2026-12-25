"""Run the evals with real Gemini.

    uv run python -m evals.run                 # all cases
    uv run python -m evals.run --only medical,safety
    uv run python -m evals.run --case book-full-details
    uv run python -m evals.run --delay 6      # slower, for tight free-tier limits

Writes evals/results/<time>.json (full chats) and adds a line to evals/history.csv.
"""
import argparse
import asyncio
import csv
import json
import os
import subprocess
import sys
from collections import defaultdict
from dataclasses import asdict
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv

from app.config import DEFAULT_MODELS
from app.faq import GeminiEmbedder, InMemoryFaqStore
from app.llm import make_models
from app.router import IntentRouter

from .cases import CASES
from .faq_data import DEMO_FAQS
from .scoring import run_case

HERE = Path(__file__).parent


def git_commit() -> str:
    try:
        return subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], text=True, stderr=subprocess.DEVNULL).strip()
    except Exception:
        return "-"


async def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="", help="categories, comma separated")
    ap.add_argument("--case", default="", help="case ids, comma separated")
    ap.add_argument("--delay", type=float, default=4.0, help="seconds between messages (free-tier rate limits)")
    ap.add_argument("--summary-file", default="", help="also write a Markdown summary here")
    ap.add_argument("--no-router", action="store_true", help="send every message to Gemini (to compare)")
    args = ap.parse_args()

    load_dotenv()
    if not os.getenv("GOOGLE_API_KEY"):
        print("Set GOOGLE_API_KEY (in agent/.env) to run evals.")
        return 2
    names = [m.strip() for m in os.getenv("GEMINI_MODELS", DEFAULT_MODELS).split(",") if m.strip()]
    first, *rest = make_models(os.environ["GOOGLE_API_KEY"], names)
    faq = InMemoryFaqStore(DEMO_FAQS, GeminiEmbedder(os.environ["GOOGLE_API_KEY"]))  # embeds the FAQs once per run
    router = None if args.no_router else IntentRouter()

    cats = {c for c in args.only.split(",") if c}
    ids = {c for c in args.case.split(",") if c}
    cases = [c for c in CASES if (not cats or c["cat"] in cats) and (not ids or c["id"] in ids)]
    print(f"Running {len(cases)} cases with {', '.join(names)}\n")

    results = []
    for i, case in enumerate(cases, 1):
        res = await run_case(case, first, rest, lambda: asyncio.sleep(args.delay), faq, router)
        if res.status == "error":  # all models busy: wait and try this case once more
            await asyncio.sleep(20)
            res = await run_case(case, first, rest, lambda: asyncio.sleep(args.delay), faq, router)
        mark = {"pass": "PASS", "fail": "FAIL", "error": "BUSY"}[res.status]
        print(f"[{i:2}/{len(cases)}] {mark}  {res.cat:<12} {res.id}")
        for p in res.problems:
            print(f"        - {p}")
        results.append(res)

    # ---- summary ----
    by_cat = defaultdict(lambda: {"pass": 0, "fail": 0, "error": 0})
    for r in results:
        by_cat[r.cat][r.status] += 1
    passed = sum(r.status == "pass" for r in results)
    failed = sum(r.status == "fail" for r in results)
    errors = sum(r.status == "error" for r in results)
    scored = passed + failed
    score = round(100 * passed / scored, 1) if scored else 0.0

    lines = ["| Category | Pass | Fail | Busy |", "|---|---|---|---|"]
    lines += [f"| {c} | {v['pass']} | {v['fail']} | {v['error']} |" for c, v in sorted(by_cat.items())]
    lines.append(f"| **Total** | **{passed}** | **{failed}** | **{errors}** |")
    turns = sum(r.turns for r in results)
    routed = sum(r.router_turns for r in results)
    summary = "\n".join(lines) + f"\n\n**Score: {passed}/{scored} = {score}%** (busy cases not scored)\n"
    summary += f"\nMessages answered by the intent router, without Gemini: {routed} of {turns}\n"
    fails = [r for r in results if r.status == "fail"]
    if fails:
        summary += "\nFailures:\n" + "\n".join(f"- `{r.id}`: {'; '.join(r.problems)}" for r in fails) + "\n"
    print("\n" + summary)

    # ---- save ----
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    (HERE / "results").mkdir(exist_ok=True)
    out = HERE / "results" / f"{stamp}.json"
    out.write_text(json.dumps({"models": names, "commit": git_commit(), "score": score,
                               "results": [asdict(r) for r in results]}, indent=2, ensure_ascii=False), encoding="utf-8")
    hist = HERE / "history.csv"
    new_file = not hist.exists()
    with hist.open("a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        if new_file:
            w.writerow(["time", "commit", "models", "cases", "passed", "failed", "busy", "score_pct"])
        w.writerow([stamp, git_commit(), " ".join(names), len(results), passed, failed, errors, score])
    print(f"Saved {out.relative_to(HERE.parent)} and added a line to evals/history.csv")
    if args.summary_file:
        Path(args.summary_file).write_text("## Eval results\n\n" + summary, encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
