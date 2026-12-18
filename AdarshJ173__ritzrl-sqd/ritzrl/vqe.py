"""VQE-style baseline.

Energy of the LUCJ ansatz at its CCSD-initialised parameters (the point a VQE
run starts from), plus a global-depolarizing noise model: with circuit fidelity
F = (1 - p)^(n_qubits), the measured energy is F*E_ansatz + (1-F)*E_mixed,
where E_mixed is the energy of the maximally mixed state in the right electron
sector. This is a noise MODEL, labelled as such, not a hardware run.
"""
import numpy as np
from pyscf import fci

from .sqd import lucj_state


def ansatz_energy(space, state=None):
    if state is None:
        state = lucj_state(space)
    v = state.real.reshape(-1) if np.allclose(state.imag, 0) else state
    h2e = fci.direct_spin1.absorb_h1e(space.h1, space.h2, space.norb, space.nelec, 0.5)
    vec = np.asarray(state).reshape(-1)
    nstr = int(round(np.sqrt(vec.size)))
    psi = vec.reshape(nstr, nstr)
    hpsi_r = fci.direct_spin1.contract_2e(h2e, psi.real.copy(), space.norb, space.nelec)
    hpsi_i = fci.direct_spin1.contract_2e(h2e, psi.imag.copy(), space.norb, space.nelec)
    e = (np.vdot(psi.real, hpsi_r) + np.vdot(psi.imag, hpsi_i)) / np.vdot(psi, psi).real
    return float(np.real(e)) + space.ecore


def mixed_energy(space):
    hdiag = fci.direct_spin1.make_hdiag(space.h1, space.h2, space.norb, space.nelec)
    return float(np.mean(hdiag)) + space.ecore


def noisy_vqe_energy(e_ansatz, e_mixed, p, n_qubits):
    f = (1 - p) ** n_qubits
    return f * e_ansatz + (1 - f) * e_mixed
