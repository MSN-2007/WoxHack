import hashlib
import json
import os
from datetime import datetime
import streamlit as st

st.set_page_config(page_title="TrustTrace — Digital Evidence Ledger", page_icon="🛡️", layout="wide")

LEDGER_FILE = "trusttrace_ledger.json"


# --- Helper Functions ---
def compute_sha256(file_bytes: bytes) -> str:
    return hashlib.sha256(file_bytes).hexdigest()


def load_ledger() -> list:
    if os.path.exists(LEDGER_FILE):
        with open(LEDGER_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    return []


def save_ledger(ledger: list) -> None:
    with open(LEDGER_FILE, "w", encoding="utf-8") as f:
        json.dump(ledger, f, indent=2)


def compute_block_hash(block: dict) -> str:
    block_copy = {k: v for k, v in block.items() if k != "block_hash"}
    block_str = json.dumps(block_copy, sort_keys=True)
    return hashlib.sha256(block_str.encode("utf-8")).hexdigest()


def add_block(
    filename: str,
    file_hash: str,
    file_size_kb: float,
    file_type: str,
    action: str,
    handler: str,
    notes: str = "",
) -> dict:
    ledger = load_ledger()
    prev_hash = ledger[-1]["block_hash"] if ledger else "0" * 64
    block = {
        "index": len(ledger),
        "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "action": action,
        "filename": filename,
        "file_size_kb": round(file_size_kb, 2),
        "file_type": file_type or "unknown",
        "file_sha256": file_hash,
        "handler": handler,
        "notes": notes,
        "prev_hash": prev_hash,
    }
    block["block_hash"] = compute_block_hash(block)
    ledger.append(block)
    save_ledger(ledger)
    return block


def verify_chain(ledger: list) -> tuple[bool, str, int | None]:
    for i, block in enumerate(ledger):
        expected_hash = compute_block_hash(block)
        if block.get("block_hash") != expected_hash:
            return False, f"Block #{i} data was altered directly (block hash mismatch)!", i
        if i > 0 and block.get("prev_hash") != ledger[i - 1]["block_hash"]:
            return False, f"Chain link broken between Block #{i - 1} and Block #{i}!", i
    return True, "Blockchain ledger integrity verified — no tampering detected.", None


def build_report(status: str, filename: str, file_hash: str, handler: str, ref_block: dict | None) -> str:
    lines = [
        "==============================================",
        "  TRUSTTRACE DIGITAL EVIDENCE REPORT",
        "==============================================",
        f"Generated On : {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
        f"Verified By  : {handler}",
        f"File Checked : {filename}",
        f"SHA-256 Hash : {file_hash}",
        f"Result       : {status}",
    ]
    if ref_block:
        lines.extend([
            "----------------------------------------------",
            f"Matched Block     : #{ref_block['index']}",
            f"Original Handler  : {ref_block['handler']}",
            f"Original Filename : {ref_block['filename']}",
            f"Registered At     : {ref_block['timestamp']}",
            f"Case / Notes      : {ref_block['notes'] or 'N/A'}",
            f"Block Hash        : {ref_block['block_hash']}",
        ])
    lines.append("==============================================")
    return "\n".join(lines)


# --- Header & Live KPI Metrics ---
st.title("🛡️ TrustTrace")
st.caption("Blockchain-Backed Digital Evidence Integrity & Chain-of-Custody")

ledger = load_ledger()
total_blocks = len(ledger)
registered_count = sum(1 for b in ledger if b["action"] == "REGISTERED")
authentic_count = sum(1 for b in ledger if b["action"] == "VERIFIED (AUTHENTIC)")
tampered_count = sum(1 for b in ledger if b["action"] == "VERIFIED (TAMPERED/UNKNOWN)")

m1, m2, m3, m4 = st.columns(4)
m1.metric("Total Blocks", total_blocks)
m2.metric("Evidence Registered", registered_count)
m3.metric("Authentic Checks", authentic_count)
m4.metric("Tampered / Unknown Alerts", tampered_count)

tab1, tab2, tab3 = st.tabs(["1. Register Evidence", "2. Verify Integrity", "3. Blockchain Audit Log"])

# --- TAB 1: Register Evidence ---
with tab1:
    st.subheader("Upload & Register Digital Evidence")
    col1, col2 = st.columns(2)
    with col1:
        uploaded_file = st.file_uploader("Upload Evidence File", key="reg_file")
    with col2:
        handler_name = st.text_input("Investigator / Handler Name", value="Inspector Vineel")
        notes = st.text_input("Case ID / Notes", placeholder="e.g., Case #2026-041 — WhatsApp screenshot")

    if st.button("Seal Evidence on Blockchain", type="primary"):
        if not uploaded_file:
            st.error("Please upload an evidence file first.")
        elif not handler_name.strip():
            st.error("Please enter the handler's name.")
        else:
            file_bytes = uploaded_file.getvalue()
            file_hash = compute_sha256(file_bytes)
            file_size_kb = len(file_bytes) / 1024
            ledger = load_ledger()

            existing = next((b for b in ledger if b["file_sha256"] == file_hash and b["action"] == "REGISTERED"), None)
            if existing:
                st.warning(
                    f"Already sealed in **Block #{existing['index']}** ({existing['timestamp']}) "
                    f"by **{existing['handler']}** (`{existing['filename']}`)."
                )
            else:
                block = add_block(
                    uploaded_file.name,
                    file_hash,
                    file_size_kb,
                    uploaded_file.type,
                    "REGISTERED",
                    handler_name.strip(),
                    notes.strip(),
                )
                st.success(f"Evidence sealed in **Block #{block['index']}**!")
                st.code(
                    f"File         : {block['filename']} ({block['file_size_kb']} KB)\n"
                    f"File SHA-256 : {block['file_sha256']}\n"
                    f"Block Hash   : {block['block_hash']}\n"
                    f"Prev Hash    : {block['prev_hash']}",
                    language="text",
                )

# --- TAB 2: Verify Integrity ---
with tab2:
    st.subheader("Check if Evidence Has Been Tampered With")
    col1, col2 = st.columns(2)
    with col1:
        verify_file = st.file_uploader("Upload File to Verify", key="ver_file")
    with col2:
        verifier_name = st.text_input("Checked By", value="Forensic Analyst")

    if st.button("Verify Against Blockchain", type="primary"):
        if not verify_file:
            st.error("Please upload a file to verify.")
        else:
            file_bytes = verify_file.getvalue()
            check_hash = compute_sha256(file_bytes)
            file_size_kb = len(file_bytes) / 1024
            ledger = load_ledger()
            match = next((b for b in ledger if b["file_sha256"] == check_hash and b["action"] == "REGISTERED"), None)

            if match:
                add_block(
                    verify_file.name,
                    check_hash,
                    file_size_kb,
                    verify_file.type,
                    "VERIFIED (AUTHENTIC)",
                    verifier_name.strip(),
                    f"Matched Block #{match['index']}",
                )
                st.success("✅ **AUTHENTIC — NO TAMPERING DETECTED**")
                st.write(
                    f"Matches **Block #{match['index']}** registered on `{match['timestamp']}` "
                    f"by **{match['handler']}** (`{match['filename']}`)."
                )
                report_text = build_report("AUTHENTIC — NO TAMPERING", verify_file.name, check_hash, verifier_name.strip(), match)
            else:
                add_block(
                    verify_file.name,
                    check_hash,
                    file_size_kb,
                    verify_file.type,
                    "VERIFIED (TAMPERED/UNKNOWN)",
                    verifier_name.strip(),
                    "No matching hash in ledger",
                )
                st.error("🚨 **WARNING: TAMPERED OR UNREGISTERED FILE**")
                st.write("No matching SHA-256 fingerprint exists in the ledger. This file is either new or has been modified.")
                report_text = build_report("TAMPERED OR UNREGISTERED", verify_file.name, check_hash, verifier_name.strip(), None)

            st.code(f"Computed SHA-256: {check_hash}", language="text")
            st.download_button(
                label="Download Verification Report (.txt)",
                data=report_text,
                file_name=f"trusttrace_report_{verify_file.name}.txt",
                mime="text/plain",
            )

# --- TAB 3: Blockchain Audit Log ---
with tab3:
    st.subheader("Chain of Custody & Ledger Integrity")
    ledger = load_ledger()

    if not ledger:
        st.info("No evidence blocks recorded yet. Go to **1. Register Evidence** to add your first block.")
    else:
        is_valid, msg, broken_idx = verify_chain(ledger)
        if is_valid:
            st.success(f"🔗 {msg} (Total Blocks: {len(ledger)})")
        else:
            st.error(f"⚠️ {msg}")

        # Search / filter bar
        query = st.text_input("Filter logs (filename, handler, case ID, or action)", placeholder="e.g., Case #2026 or TAMPERED")

        # Demo Controls
        c1, c2 = st.columns(2)
        with c1:
            if st.button("Simulate Ledger Tampering Attack"):
                ledger[0]["handler"] = "HACKER_EDITED"
                save_ledger(ledger)
                st.rerun()
        with c2:
            if st.button("Reset Demo Ledger"):
                if os.path.exists(LEDGER_FILE):
                    os.remove(LEDGER_FILE)
                st.rerun()

        st.divider()
        for block in reversed(ledger):
            haystack = f"{block['filename']} {block['handler']} {block['notes']} {block['action']}".lower()
            if query.strip() and query.strip().lower() not in haystack:
                continue
            prefix = "🚨 " if broken_idx == block["index"] else ""
            with st.expander(f"{prefix}Block #{block['index']} — {block['action']} | {block['filename']} ({block['timestamp']})"):
                st.json(block)

        # --- Unblock / Manual Override Section ---
        st.divider()
        st.subheader("Unblock / Manually Approve a Flagged Image")
        flagged_blocks = [b for b in ledger if b["action"] == "VERIFIED (TAMPERED/UNKNOWN)"]

        if not flagged_blocks:
            st.caption("No flagged or blocked files right now.")
        else:
            options = {
                f"Block #{b['index']} — {b['filename']} ({b['timestamp']})": b
                for b in flagged_blocks
            }
            selected_label = st.selectbox("Select Flagged Entry", list(options.keys()))
            admin_name = st.text_input("Authorizing Officer", value="Chief Inspector")
            reason = st.text_input("Reason for Unblocking", placeholder="e.g., Re-saved as JPEG; visually verified original")

            if st.button("Approve & Unblock File", type="primary"):
                target = options[selected_label]
                if not reason.strip():
                    st.error("Please enter a reason for unblocking.")
                else:
                    new_block = add_block(
                        target["filename"],
                        target["file_sha256"],
                        target["file_size_kb"],
                        target["file_type"],
                        "REGISTERED",
                        admin_name.strip(),
                        f"UNBLOCKED from Block #{target['index']}: {reason.strip()}",
                    )
                    st.success(f"Unblocked! Logged as new **Block #{new_block['index']}**. Future checks of this image will pass as **AUTHENTIC**.")
                    st.rerun()