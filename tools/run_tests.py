"""Run the browser test suite headlessly and print the result.

Usage (from the repo root):  python3 tools/run_tests.py [--only NAME]

Serves the repo on a free localhost port, opens tests/ in headless Firefox,
waits for the page to POST its summary back, prints it, and exits 0 only if
every test passed.
"""
import argparse
import functools
import http.server
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TIMEOUT_S = 90


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help="run one test file, e.g. weights")
    args = ap.parse_args()

    result = {}
    done = threading.Event()

    class Handler(http.server.SimpleHTTPRequestHandler):
        def do_POST(self):
            if self.path.startswith("/tests/__report"):
                n = int(self.headers.get("Content-Length", 0))
                result["text"] = self.rfile.read(n).decode()
                self.send_response(204)
                self.end_headers()
                done.set()
            else:
                self.send_error(404)

        def end_headers(self):
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

        def log_message(self, *a):
            pass

    port = free_port()
    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", port), functools.partial(Handler, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()

    url = f"http://127.0.0.1:{port}/tests/?report={port}"
    if args.only:
        url += f"&only={args.only}"

    # Snap Firefox can only write profiles under the user's home.
    base = Path.home() / "snap" / "firefox" / "common"
    base = base if base.exists() else None
    profile = tempfile.mkdtemp(prefix="liftlog-test-", dir=base)
    # Let the test page close its own window so Firefox exits when done.
    Path(profile, "user.js").write_text(
        'user_pref("dom.allow_scripts_to_close_windows", true);\n')
    env = dict(os.environ, MOZ_HEADLESS="1")
    ff = subprocess.Popen(
        ["firefox", "--headless", "--no-remote", "--profile", profile,
         "--screenshot", str(Path(profile, "shot.png")), url],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=env)
    try:
        finished = done.wait(TIMEOUT_S)
    finally:
        try:
            ff.terminate()
            ff.wait(10)
        except (OSError, subprocess.TimeoutExpired):
            pass  # the snap launcher hands off; the page closes Firefox itself
        server.shutdown()
        shutil.rmtree(profile, ignore_errors=True)

    if not finished:
        print(f"TIMEOUT: no result from the test page after {TIMEOUT_S}s")
        return 2
    text = result["text"]
    print(text)
    return 0 if " / FAIL 0" in text.splitlines()[0] else 1


if __name__ == "__main__":
    sys.exit(main())
