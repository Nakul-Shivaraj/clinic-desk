"""Call-back sorting model (trained here, served by the web app)."""
import json

from app.callback_model import EXPORT, evaluate, export, train_all


def test_held_out_quality():
    runs = [evaluate(s) for s in (1, 2, 3)]
    assert sum(r["accuracy"] for r in runs) / 3 >= 0.65
    assert sum(r["sure_accuracy"] for r in runs) / 3 >= 0.72  # when it is confident, it's usually right


def test_exported_file_is_up_to_date():
    """If the examples change, re-run `uv run python -m app.callback_model` so the web app gets the new model."""
    fresh = export(train_all())
    saved = json.loads(EXPORT.read_text(encoding="utf-8"))
    assert saved["classes"] == fresh["classes"] and saved["words"]["vocab"] == fresh["words"]["vocab"]
    for a, b in zip(saved["checks"], fresh["checks"]):
        assert all(abs(x - y) < 1e-4 for x, y in zip(a["probs"], b["probs"]))
