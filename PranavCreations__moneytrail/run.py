"""One-command launcher for MoneyTrail backend (FastAPI) and frontend (Vite)."""

import os
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def _terminate_tree(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/PID", str(proc.pid), "/T", "/F"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
    else:
        proc.terminate()


def main() -> int:
    python_exe = sys.executable
    npm_exe = shutil.which("npm.cmd") or shutil.which("npm")
    if not npm_exe:
        print("Error: npm not found on PATH.", file=sys.stderr)
        return 1

    backend_cmd = [
        python_exe,
        "-m",
        "uvicorn",
        "backend.main:app",
        "--host",
        "127.0.0.1",
        "--port",
        "8000",
    ]
    frontend_cmd = [npm_exe, "run", "dev"]

    print("Starting MoneyTrail backend on http://127.0.0.1:8000 ...")
    backend_proc = subprocess.Popen(backend_cmd, cwd=str(ROOT))
    print("Starting MoneyTrail frontend on http://127.0.0.1:5173 ...")
    frontend_proc = subprocess.Popen(frontend_cmd, cwd=str(ROOT / "frontend"))

    def handle_sig(*_args):
        raise KeyboardInterrupt

    signal.signal(signal.SIGINT, handle_sig)
    signal.signal(signal.SIGTERM, handle_sig)

    try:
        while True:
            if backend_proc.poll() is not None:
                print(f"Backend exited with code {backend_proc.returncode}")
                return backend_proc.returncode or 0
            if frontend_proc.poll() is not None:
                print(f"Frontend exited with code {frontend_proc.returncode}")
                return frontend_proc.returncode or 0
            time.sleep(0.5)
    except KeyboardInterrupt:
        return 0
    finally:
        _terminate_tree(frontend_proc)
        _terminate_tree(backend_proc)


if __name__ == "__main__":
    raise SystemExit(main())
