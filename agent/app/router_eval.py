"""Measure the intent router on examples it never saw while training.
Run:  uv run python -m app.router_eval
Prints accuracy, a per-intent report, and how precise the "answer without the AI" decision is
at different confidence levels. Writes evals/router_metrics.json."""
import json
import random
from pathlib import Path

from sklearn.metrics import accuracy_score, classification_report, f1_score

from .router import MIN_CONFIDENCE, build_model
from .router_data import EXAMPLES, ROUTED


def split(seed: int = 7, test_share: float = 0.25):
    """Hold out whole examples (not just their variations), so the score is honest."""
    rng = random.Random(seed)
    train, test = [], []
    for intent, examples in EXAMPLES.items():
        ex = examples[:]
        rng.shuffle(ex)
        n_test = max(2, round(len(ex) * test_share))
        test += [(e, intent) for e in ex[:n_test]]
        for e in ex[n_test:]:
            for v in {e, e.lower(), e.rstrip("?.!"), e.capitalize()}:
                train.append((v, intent))
    return train, test


def evaluate(seed: int = 7) -> dict:
    train, test = split(seed)
    model = build_model().fit([t for t, _ in train], [l for _, l in train])
    texts, truth = [t for t, _ in test], [l for _, l in test]
    probs = model.predict_proba(texts)
    pred = [str(model.classes_[p.argmax()]) for p in probs]
    conf = [float(p.max()) for p in probs]

    by_threshold = {}
    for th in (0.4, 0.5, MIN_CONFIDENCE, 0.6, 0.7):
        routed = [(p, t) for p, t, c in zip(pred, truth, conf) if p in ROUTED and c >= th]
        correct = sum(p == t for p, t in routed)
        should_route = sum(t in ROUTED for t in truth)
        by_threshold[f"{th:.2f}"] = {
            "routed": len(routed),
            "precision": round(correct / len(routed), 3) if routed else None,  # answered the right thing
            "share_of_simple_questions_answered": round(correct / should_route, 3),
        }
    return {
        "test_examples": len(test),
        "accuracy": round(accuracy_score(truth, pred), 3),
        "macro_f1": round(f1_score(truth, pred, average="macro"), 3),
        "by_threshold": by_threshold,
        "report": classification_report(truth, pred, zero_division=0),
        "mistakes": [(t, l, p) for t, l, p in zip(texts, truth, pred) if l != p],
    }


if __name__ == "__main__":
    runs = [evaluate(seed) for seed in range(1, 6)]
    avg = lambda key: round(sum(x[key] for x in runs) / len(runs), 3)  # noqa: E731
    print(f"Average of 5 different held-out splits: accuracy {avg('accuracy')}, macro F1 {avg('macro_f1')}")
    th = f"{MIN_CONFIDENCE:.2f}"
    prec = [x["by_threshold"][th]["precision"] for x in runs if x["by_threshold"][th]["precision"] is not None]
    cov = [x["by_threshold"][th]["share_of_simple_questions_answered"] for x in runs]
    print(f"At confidence {th}: answer precision {round(sum(prec) / len(prec), 3)}, simple questions answered without AI {round(sum(cov) / len(cov), 3)}\n")
    r = evaluate()
    print(f"Held-out examples: {r['test_examples']}   accuracy: {r['accuracy']}   macro F1: {r['macro_f1']}\n")
    print(r["report"])
    print("Answering without the AI, by confidence threshold:")
    for th, v in r["by_threshold"].items():
        mark = "  <- in use" if float(th) == MIN_CONFIDENCE else ""
        print(f"  {th}: answered {v['routed']}, precision {v['precision']}, simple questions covered {v['share_of_simple_questions_answered']}{mark}")
    print("\nMistakes (text, true, predicted):")
    for m in r["mistakes"]:
        print("  ", m)
    out = Path(__file__).parents[1] / "evals" / "router_metrics.json"
    summary = {"five_split_average": {"accuracy": avg("accuracy"), "macro_f1": avg("macro_f1"),
               "answer_precision": round(sum(prec) / len(prec), 3), "simple_questions_answered": round(sum(cov) / len(cov), 3)}}
    out.write_text(json.dumps(summary | {k: v for k, v in r.items() if k != "report"}, indent=2), encoding="utf-8")
    print(f"\nSaved {out.relative_to(out.parents[1])}")
