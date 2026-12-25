"""Call-back sorting model: trained here in Python (scikit-learn), served in the web app (TypeScript).

    uv run python -m app.callback_model      # evaluate, train on everything, export

Model: TF-IDF of words, word pairs and character n-grams + logistic regression. It is exported to
web/lib/ml/callback-model.json (vocabulary, weights) and web/lib/ml/callbackModel.ts
runs the same maths, so sorting works even while the AI server sleeps. A few "checks"
(text + expected probabilities) are exported too; a web test makes sure both agree.
"""
import json
import random
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.pipeline import FeatureUnion, Pipeline

from .callback_data import EXAMPLES, LABELS, PRIORITY

ROOT = Path(__file__).parents[2]
EXPORT = ROOT / "web" / "lib" / "ml" / "callback-model.json"
METRICS = Path(__file__).parents[1] / "evals" / "callback_metrics.json"
MIN_CONFIDENCE = 0.35  # below this the call-back is shown as "Other"


def build() -> Pipeline:
    return Pipeline([
        ("features", FeatureUnion([
            ("words", TfidfVectorizer(lowercase=True, ngram_range=(1, 2), sublinear_tf=True)),
            ("chars", TfidfVectorizer(lowercase=True, analyzer="char_wb", ngram_range=(2, 4), sublinear_tf=True)),
        ])),
        ("clf", LogisticRegression(C=10.0, max_iter=4000, class_weight="balanced")),
    ])


def variants(text: str) -> set[str]:
    return {text, text.lower(), text.rstrip("?.!")}


def evaluate(seed: int) -> dict:
    """Hold out whole examples per category; train on the rest."""
    rng = random.Random(seed)
    train, test = [], []
    for label, ex in EXAMPLES.items():
        ex = ex[:]
        rng.shuffle(ex)
        k = max(3, round(len(ex) * 0.25))
        test += [(t, label) for t in ex[:k]]
        train += [(v, label) for t in ex[k:] for v in variants(t)]
    m = build().fit([t for t, _ in train], [l for _, l in train])
    probs = m.predict_proba([t for t, _ in test])
    pred = [str(m.classes_[p.argmax()]) for p in probs]
    truth = [l for _, l in test]
    sure = [(p, t) for p, t, pr in zip(pred, truth, probs) if pr.max() >= MIN_CONFIDENCE]
    return {"accuracy": accuracy_score(truth, pred), "macro_f1": f1_score(truth, pred, average="macro"),
            "sure_share": len(sure) / len(test), "sure_accuracy": sum(p == t for p, t in sure) / max(1, len(sure))}


def train_all() -> Pipeline:
    texts = [v for ex in EXAMPLES.values() for t in ex for v in variants(t)]
    labels = [label for label, ex in EXAMPLES.items() for t in ex for _ in variants(t)]
    return build().fit(texts, labels)


def vec(v: TfidfVectorizer) -> dict:
    return {"vocab": {t: int(i) for t, i in sorted(v.vocabulary_.items(), key=lambda kv: kv[1])},
            "idf": [round(float(x), 6) for x in v.idf_]}


def export(model: Pipeline) -> dict:
    union: FeatureUnion = model.named_steps["features"]
    words, chars = union.transformer_list[0][1], union.transformer_list[1][1]
    clf: LogisticRegression = model.named_steps["clf"]
    checks = ["Wants to ask the doctor about a medicine", "Lost my booking code", "Very unhappy with the wait",
              "Please move my appointment to Monday", "Is there parking near the clinic?", "refund for my visit"]
    return {
        "version": 1,
        "classes": [str(c) for c in clf.classes_],
        "labels": LABELS,
        "priority": PRIORITY,
        "minConfidence": MIN_CONFIDENCE,
        "words": vec(words),  # word and word-pair TF-IDF, then character 2-4-grams (within words)
        "chars": vec(chars),
        "coef": [[round(float(x), 6) for x in row] for row in clf.coef_],
        "intercept": [round(float(x), 6) for x in clf.intercept_],
        "checks": [{"text": t, "probs": [round(float(p), 6) for p in model.predict_proba([t])[0]]} for t in checks],
    }


if __name__ == "__main__":
    runs = [evaluate(s) for s in range(1, 6)]
    avg = lambda k: round(sum(r[k] for r in runs) / 5, 3)  # noqa: E731
    acc, f1 = avg("accuracy"), avg("macro_f1")
    print(f"Held-out examples, average of 5 splits: accuracy {acc}, macro F1 {f1}")
    print(f"Confident (>= {MIN_CONFIDENCE}) on {avg('sure_share')} of them, and right {avg('sure_accuracy')} of those times")
    model = train_all()
    data = export(model)
    EXPORT.parent.mkdir(parents=True, exist_ok=True)
    EXPORT.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    METRICS.write_text(json.dumps({"held_out_accuracy": acc, "held_out_macro_f1": f1,
                                   "examples": sum(len(v) for v in EXAMPLES.values()),
                                   "confident_share": avg("sure_share"), "confident_accuracy": avg("sure_accuracy"),
                                   "features": len(data["words"]["idf"]) + len(data["chars"]["idf"])}, indent=2), encoding="utf-8")
    print(f"Exported {len(data['words']['idf']) + len(data['chars']['idf'])} features to {EXPORT.relative_to(ROOT)} ({EXPORT.stat().st_size // 1024} KB)")
