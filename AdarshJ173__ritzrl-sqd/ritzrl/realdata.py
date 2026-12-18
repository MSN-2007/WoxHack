"""Real IBM-hardware SQD samples from AlainChance/SQD_Alain (MIT licence, Zenodo concept DOI
10.5281/zenodo.25308584).

The upstream files are numpy object arrays holding a pickled qiskit BitArray. We never call
pickle.load on them: `read_bitarray` uses a restricted unpickler that only rebuilds plain numpy
arrays and maps the BitArray class onto a passive container, so no upstream code can run.

Bit convention (qiskit-addon-sqd): qubit q is bit q counted from the right of the bitstring;
qubits 0..norb-1 are alpha orbitals 0..norb-1 and qubits norb..2norb-1 are beta orbitals.
Our strings are integers with bit i set when orbital i is occupied (pyscf convention).
"""
import io
import json
import pickle

import numpy as np


class _BitArrayState:
    def __setstate__(self, state):
        self.state = state


class _SafeUnpickler(pickle.Unpickler):
    ALLOWED = {
        ("numpy._core.multiarray", "_reconstruct"),
        ("numpy.core.multiarray", "_reconstruct"),
        ("numpy", "ndarray"),
        ("numpy", "dtype"),
    }

    def find_class(self, module, name):
        if (module, name) in self.ALLOWED:
            return super().find_class(module, name)
        if (module, name) == ("qiskit.primitives.containers.bit_array", "BitArray"):
            return _BitArrayState
        raise pickle.UnpicklingError(f"refused global {module}.{name}")


def read_bitarray(path):
    """Return (bool matrix shots x num_bits in qubit order q0..q{n-1}, num_bits)."""
    with open(path, "rb") as f:
        version = np.lib.format.read_magic(f)
        if version == (1, 0):
            np.lib.format.read_array_header_1_0(f)
        else:
            np.lib.format.read_array_header_2_0(f)
        obj = _SafeUnpickler(io.BytesIO(f.read())).load()
    ba = obj.item() if isinstance(obj, np.ndarray) else obj
    state = ba.state
    if isinstance(state, tuple):  # (None, slotstate) form
        state = {k: v for part in state if isinstance(part, dict) for k, v in part.items()}
    arr = np.asarray(state["_array"], dtype=np.uint8)
    nbits = int(state["_num_bits"])
    arr = arr.reshape(-1, arr.shape[-1])
    bits = np.unpackbits(arr, axis=1, bitorder="big")[:, -nbits:]  # leftmost = highest qubit
    return bits[:, ::-1].astype(bool), nbits


def to_strings(bits, norb):
    """Split qubit-ordered bits into alpha and beta occupation integers."""
    assert bits.shape[1] == 2 * norb, (bits.shape, norb)
    w = (np.int64(1) << np.arange(norb, dtype=np.int64))
    alpha = bits[:, :norb].astype(np.int64) @ w
    beta = bits[:, norb:].astype(np.int64) @ w
    return alpha, beta


def read_config(path):
    return json.load(open(path))
