import sys
sys.path.insert(0, ".")
from scripts.evaluate import HELD_OUT, TRAIN


def test_train_and_heldout_bond_lengths_are_disjoint():
    assert not set(HELD_OUT) & set(TRAIN)


def test_training_scripts_only_use_train_geometries():
    import re
    for f in ["scripts/train_selector.py", "scripts/pretrain_mle.py", "scripts/fci_weights.py"]:
        try:
            src = open(f).read()
        except FileNotFoundError:
            continue
        for r in HELD_OUT:
            assert not re.search(rf"\b{r}\b", src), (f, r)
