"""Switch DemoKart's planted bugs off or back on while it runs, without a restart.

  python demo_shop/fix.py B01 B05      fix some bugs
  python demo_shop/fix.py all          fix every bug
  python demo_shop/fix.py reset        bring every bug back
  python demo_shop/fix.py              show which bugs are fixed
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).parent
FIXES_FILE = HERE / "fixes.json"
PLANTED = {b["id"]: b["title"] for b in json.loads((HERE / "planted_bugs.json").read_text(encoding="utf-8"))}


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    fixes = set(json.loads(FIXES_FILE.read_text(encoding="utf-8"))) if FIXES_FILE.exists() else set()
    for arg in (a.upper() for a in sys.argv[1:]):
        if arg == "RESET":
            fixes.clear()
        elif arg == "ALL":
            fixes.update(PLANTED)
        elif arg in PLANTED:
            fixes.add(arg)
        else:
            sys.exit(f"Unknown bug '{arg}'. Use B01-B13, all or reset.")
    FIXES_FILE.write_text(json.dumps(sorted(fixes)), encoding="utf-8")
    for bug, title in PLANTED.items():
        print(f"  {'fixed ' if bug in fixes else 'BROKEN'}  {bug}  {title}")


if __name__ == "__main__":
    main()
