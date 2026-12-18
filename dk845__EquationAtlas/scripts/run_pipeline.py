"""Run the Bronze -> Silver -> Gold pipeline on PDF files or folders.

Examples (from the project root):
    python scripts\\run_pipeline.py data\\raw\\arxiv --domain arxiv
    python scripts\\run_pipeline.py paper.pdf --domain mathematics
    python scripts\\run_pipeline.py --stats
"""
import argparse
import json
import sys
from pathlib import Path

from equationatlas.pipeline import process_pdf
from equationatlas.utils import db


def collect_pdfs(paths):
    files = []
    for raw in paths:
        path = Path(raw)
        if path.is_dir():
            files.extend(sorted(path.rglob("*.pdf")))
        elif path.suffix.lower() == ".pdf" and path.exists():
            files.append(path)
        else:
            print(f"Skipping (not a PDF or not found): {path}")
    return files


def main():
    parser = argparse.ArgumentParser(description="Run the EquationAtlas pipeline.")
    parser.add_argument("paths", nargs="*", help="PDF files or folders containing PDFs")
    parser.add_argument("--domain", default="arxiv", help="Domain folder name, e.g. arxiv, biology, mathematics")
    parser.add_argument("--stats", action="store_true", help="Print pipeline statistics and exit")
    args = parser.parse_args()

    db.init_db()
    if args.stats:
        print(json.dumps(db.pipeline_stats(), indent=2))
        return

    files = collect_pdfs(args.paths)
    if not files:
        sys.exit("No PDF files to process. Pass a PDF path or a folder containing PDFs.")

    results = [process_pdf(f, args.domain) for f in files]

    print("\nResults:")
    for r in results:
        detail = r["error"] or ""
        print(f"  {r['status']:<10} {r['file']}  doc_id={r['doc_id']}  {detail}")
    failed = sum(r["status"] == "failed" for r in results)
    print(f"\nProcessed {len(results)} file(s); {failed} failed.")


if __name__ == "__main__":
    main()
