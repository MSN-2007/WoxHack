"""Every headline number in the model card must equal a recomputation from results/."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.check_published import headline  # noqa: E402


def test_model_card_prints_every_recomputed_number():
    card = (ROOT / "hf" / "model_README.md").read_text()
    missing = [(label, val) for label, val in headline() if val not in card]
    assert not missing, missing


def test_readme_prints_the_80_and_240_string_means():
    readme = (ROOT / "README.md").read_text()
    for label, val in headline():
        if label.endswith("mean"):
            assert val in readme, (label, val)
