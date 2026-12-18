"""Build step: copy docs/ and results/*.json from the public GitHub repo into /app."""
import io
import pathlib
import sys
import tarfile
import urllib.request

repo, ref = sys.argv[1], sys.argv[2]
data = urllib.request.urlopen(f"https://codeload.github.com/{repo}/tar.gz/{ref}", timeout=180).read()
root = pathlib.Path("/app")
with tarfile.open(fileobj=io.BytesIO(data)) as tar:
    for m in tar.getmembers():
        parts = pathlib.PurePosixPath(m.name).parts[1:]
        if not parts or not m.isfile() or ".." in parts:
            continue
        if parts[0] == "docs":
            dest = root / "site" / pathlib.PurePosixPath(*parts[1:])
        elif parts[0] == "results" and len(parts) == 2 and parts[1].endswith(".json"):
            dest = root / "results" / parts[1]
        else:
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(tar.extractfile(m).read())
print("site files:", sum(1 for p in (root / "site").rglob("*") if p.is_file()))
print("result files:", sorted(p.name for p in (root / "results").glob("*.json")))
if not (root / "site" / "index.html").exists():
    sys.exit("index.html missing from the archive")
