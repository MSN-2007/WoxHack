#!/usr/bin/env python3
"""
Merge test_v.01.csv (team name + PSID + GitHub) with wohack_F.csv (team info).

Matching rules:
  1. Exact normalized team name.
  2. If multiple exact rows, prefer the one whose leader/form/member emails
     include the submitter email (e.g. Kanyarasi form 65 vs form 3).
  3. If no team-name match, match on submitter email.
  4. Anything else is flagged "unmatched" rather than guessed.

PSIDs are whitespace-cleaned and checked against the 71 IDs in the WoxHack
problem-statement PDF (1.1-9.15). Invalid values are flagged, not corrected.
"""

import argparse
import csv
import os
import re
from collections import Counter, defaultdict

DEFAULT_TEST = r"C:\Users\sumiy\Downloads\test_v.01.csv"
DEFAULT_F = r"C:\Users\sumiy\Downloads\woxhack_F.csv"
DEFAULT_OUT = r"C:\Users\sumiy\Downloads\wohack_test_v_merged.csv"
DEFAULT_SUMMARY = r"C:\Users\sumiy\Downloads\wohack_test_v_merge_summary.txt"

# 1.1-1.7, 2.1-2.4, 3.1-3.5, 4.1-4.10, 5.1-5.10, 6.1-6.10,
# 7.1-7.5, 8.1-8.5, 9.1-9.15  -> 71 IDs
PSIDS = {
    f"{cat}.{n}"
    for cat, count in [
        (1, 7), (2, 4), (3, 5), (4, 10), (5, 10),
        (6, 10), (7, 5), (8, 5), (9, 15),
    ]
    for n in range(1, count + 1)
}

F_COLUMNS = [
    "team_name", "team_leader", "leader_email", "leader_roll", "leader_year",
    "leader_phone", "leader_section", "form_email", "submitter", "secondary_phone",
    "declared_member_count", "team_member_count", "member_count", "count_status",
    "member_names", "member_rolls", "member_emails", "member_years",
    "member_sections", "multi_team", "data_flags", "form_id", "source_row",
    "submitted_at",
]


def read_csv(path):
    raw = open(path, "rb").read()
    for enc in ("utf-8-sig", "utf-8", "cp1252"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    else:
        raise ValueError(f"Could not decode {path}")
    return list(csv.DictReader(text.splitlines()))


def norm_team(value):
    s = (value or "").strip().lower()
    s = re.sub(r"_ +", " ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def norm_email(value):
    return (value or "").strip().lower()


def f_emails(row):
    out = {norm_email(row.get("leader_email", "")), norm_email(row.get("form_email", ""))}
    for email in (row.get("member_emails") or "").split("|"):
        if norm_email(email):
            out.add(norm_email(email))
    return {x for x in out if x}


def pick_f(test_row, f_rows):
    """Return (matched_f_row_or_None, status, note)."""
    team = norm_team(test_row.get("Team Name", ""))
    email = norm_email(test_row.get("Email", ""))

    exact = [r for r in f_rows if norm_team(r.get("team_name", "")) == team]
    email_hits = [r for r in f_rows if email and email in f_emails(r)]

    if len(exact) == 1:
        note = ""
        if email_hits and id(email_hits[0]) != id(exact[0]):
            note = "exact team match, but email points to a different F row"
        return exact[0], "exact", note

    if len(exact) > 1:
        preferred = [r for r in exact if email and email in f_emails(r)]
        if len(preferred) == 1:
            return (
                preferred[0],
                "exact+email",
                f"{len(exact)} exact team rows; used email match -> "
                f"form {preferred[0].get('form_id') or 'submitter-added'}",
            )
        chosen = preferred[0] if preferred else exact[0]
        return (
            chosen,
            "ambiguous",
            f"{len(exact)} exact team rows"
            + (f" and {len(preferred)} email matches" if preferred else "")
            + f"; used first -> form {chosen.get('form_id') or 'submitter-added'}",
        )

    if len(email_hits) == 1:
        return (
            email_hits[0],
            "email",
            "team name not found; matched by email -> "
            f"form {email_hits[0].get('form_id') or 'submitter-added'}",
        )

    if len(email_hits) > 1:
        return (
            email_hits[0],
            "ambiguous",
            f"{len(email_hits)} email matches; used first -> "
            f"form {email_hits[0].get('form_id') or 'submitter-added'}",
        )

    return None, "unmatched", "no team-name or email match"


def clean_psid(value):
    return re.sub(r"\s+", "", value or "")


def psid_check(psid):
    if not psid:
        return "missing", "empty PSID"
    if not re.fullmatch(r"\d\.\d+", psid):
        return "invalid", "not a PSID number"
    if psid not in PSIDS:
        return "invalid", "PSID not in 1.1-9.15 list"
    return "ok", ""


def suggest_psid(raw):
    """Only suggest, never overwrite. The two rows with pasted question text
    are clearly the DeepFakeProof statement (7.5)."""
    text = (raw or "").lower()
    if "fake content" in text or "deepfake" in text or "authenticity of digital" in text:
        return "7.5"
    return ""


def github_key(url):
    return re.sub(r"\.git/?$", "", (url or "").strip().lower().rstrip("/"))


def main():
    ap = argparse.ArgumentParser(description="Merge WOXHACK test_v team list with wohack_F team info.")
    ap.add_argument("--test", default=DEFAULT_TEST)
    ap.add_argument("--f", default=DEFAULT_F)
    ap.add_argument("--out", default=DEFAULT_OUT)
    ap.add_argument("--summary", default=None)
    args = ap.parse_args()

    summary_path = args.summary or os.path.splitext(args.out)[0] + "_summary.txt"

    test_rows = read_csv(args.test)
    f_rows = read_csv(args.f)

    f_name_counts = Counter(norm_team(r.get("team_name", "")) for r in f_rows)
    gh_counts = Counter(github_key(r.get("GitHub Repository link", "")) for r in test_rows)
    team_counts = Counter(norm_team(r.get("Team Name", "")) for r in test_rows)
    email_counts = Counter(norm_email(r.get("Email", "")) for r in test_rows)

    merged = []
    for idx, src in enumerate(test_rows, start=1):
        f_row, status, note = pick_f(src, f_rows)
        psid = clean_psid(src.get("Problem Statement ID", ""))
        psid_state, psid_issue = psid_check(psid)
        suggested = suggest_psid(src.get("Problem Statement ID", ""))
        if psid_state == "ok":
            unique_code = f"{idx:02d}-{psid}"
            code_status = "ok"
        else:
            unique_code = ""
            code_status = "missing PSID" + (f"; suggested {suggested}" if suggested else "")

        gh = github_key(src.get("GitHub Repository link", ""))
        team_key = norm_team(src.get("Team Name", ""))
        email_key = norm_email(src.get("Email", ""))

        row = dict(src)
        row["team_no"] = f"{idx:02d}"
        row["match_status"] = status
        row["match_note"] = note
        row["psid_clean"] = psid
        row["psid_check"] = psid_state
        row["psid_issue"] = psid_issue
        row["psid_suggested"] = suggested
        row["unique_code"] = unique_code
        row["code_status"] = code_status
        row["duplicate_github"] = "yes" if gh and gh_counts[gh] > 1 else "no"
        row["duplicate_team_in_test"] = "yes" if team_key and team_counts[team_key] > 1 else "no"
        row["duplicate_email_in_test"] = "yes" if email_key and email_counts[email_key] > 1 else "no"

        if f_row is None:
            for col in F_COLUMNS:
                row[f"F_{col}"] = ""
            row["F_form_id"] = ""
            row["F_duplicate_team"] = "no"
        else:
            for col in F_COLUMNS:
                row[f"F_{col}"] = f_row.get(col, "")
            f_team_key = norm_team(f_row.get("team_name", ""))
            row["F_duplicate_team"] = "yes" if f_name_counts[f_team_key] > 1 else "no"

        merged.append(row)

    fieldnames = list(test_rows[0].keys()) + [
        "team_no", "match_status", "match_note", "psid_clean", "psid_check",
        "psid_issue", "psid_suggested", "unique_code", "code_status",
        "duplicate_github", "duplicate_team_in_test", "duplicate_email_in_test",
    ] + [f"F_{c}" for c in F_COLUMNS] + ["F_duplicate_team"]

    out_dir = os.path.dirname(args.out)
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
    with open(args.out, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(merged)

    status_counts = Counter(r["match_status"] for r in merged)
    psid_bad = [r for r in merged if r["psid_check"] != "ok"]
    dup_gh = defaultdict(list)
    for r in merged:
        key = github_key(r.get("GitHub Repository link", ""))
        if key:
            dup_gh[key].append(r)
    dup_gh_groups = {k: v for k, v in dup_gh.items() if len(v) > 1}
    dup_teams = {k: v for k, v in team_counts.items() if v > 1}

    lines = []
    lines.append("WOXHACK test_v + wohack_F merge summary")
    lines.append("=" * 42)
    lines.append(f"test rows: {len(test_rows)}")
    lines.append(f"F rows: {len(f_rows)}")
    lines.append(f"output rows: {len(merged)}")
    lines.append("")
    lines.append("match status:")
    for status in ["exact", "exact+email", "email", "ambiguous", "unmatched"]:
        lines.append(f"  {status:12s} {status_counts.get(status, 0)}")
    lines.append("")
    lines.append(f"invalid/missing PSIDs: {len(psid_bad)}")
    for r in psid_bad:
        lines.append(
            f"  Id {r.get('Id')} | {r.get('Team Name')} | raw={r.get('Problem Statement ID')!r} "
            f"| clean={r.get('psid_clean')!r} | {r.get('psid_issue')}"
            + (f" | suggested {r.get('psid_suggested')}" if r.get("psid_suggested") else "")
            + f" | unique_code={r.get('unique_code')!r} ({r.get('code_status')})"
        )
    lines.append("")
    lines.append(
        f"unique codes: {sum(1 for r in merged if r['code_status'] == 'ok')} ok, "
        f"{sum(1 for r in merged if r['code_status'] != 'ok')} missing"
    )
    lines.append("")
    lines.append(f"duplicate GitHub URLs: {len(dup_gh_groups)} groups")
    for key, group in dup_gh_groups.items():
        lines.append(f"  {key} -> Ids {[r.get('Id') for r in group]}")
    lines.append("")
    lines.append(f"duplicate team names in test: {len(dup_teams)}")
    for key, count in dup_teams.items():
        lines.append(f"  {key!r} -> {count} rows")
    lines.append("")
    lines.append(f"F duplicate team names: {sum(1 for c in f_name_counts.values() if c > 1)}")
    lines.append("")
    lines.append(f"output: {args.out}")
    lines.append(f"summary: {summary_path}")

    summary = "\n".join(lines) + "\n"
    with open(summary_path, "w", encoding="utf-8") as f:
        f.write(summary)
    print(summary)


if __name__ == "__main__":
    main()
