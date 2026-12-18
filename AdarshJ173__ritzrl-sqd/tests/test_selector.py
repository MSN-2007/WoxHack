import sys
sys.path.insert(0, ".")
import torch
from ritzrl.selector import Selector


def test_plackett_luce_draws_are_distinct_and_logp_consistent():
    torch.manual_seed(0)
    m = Selector(); f = torch.randn(60, 10)
    idx, lp = m.sample(f, 10, 16)
    assert all(len(set(r.tolist())) == 10 for r in idx)
    assert torch.allclose(lp, Selector.logp(m(f), idx))
    assert (lp < 0).all()


def test_untrained_selector_is_pt2_greedy():
    m = Selector(); f = torch.randn(40, 10)
    assert list(m.greedy(f, 7)) == list(torch.topk(f[:, 0], 7).indices)
