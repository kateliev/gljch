"""Development server for gljch.

    python tools/serve.py            http://localhost:8000
    python tools/serve.py --pages    http://localhost:8001, the way GitHub Pages serves it

The normal mode sends the COOP/COEP headers that make wait() a real sleep, keeps
programs from reaching the network, and tells the browser to cache nothing.
--pages sends nothing of it, so the service worker has to do the job, as it does
on GitHub Pages.
"""
import argparse
import functools
import http.server
import pathlib
import re
import sys

import files

APP = pathlib.Path(__file__).resolve().parent.parent / "app"


def constant(name):
    """From sw.js, so that it is written down only once."""
    return re.search(rf"^const {name} = (.+);$", (APP / "sw.js").read_text("utf-8"), re.M)[1]


PROGRAMS = tuple(re.findall(r"'([^']+)'", constant("PROGRAMS")))
PROGRAM_POLICY = constant("PROGRAM_POLICY").strip('"')


class Handler(http.server.SimpleHTTPRequestHandler):
    like_pages = False
    # Spelled out because Windows may have its own ideas in the registry.
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".css": "text/css",
        ".html": "text/html; charset=utf-8",
        ".json": "application/json",
        ".svg": "image/svg+xml",
        ".webmanifest": "application/manifest+json",
    }

    def do_GET(self):
        path = self.path.split("?")[0].removeprefix("/")
        make = files.MADE.get(path + ("index.html" if path.endswith("/") else ""))
        if not make:
            return super().do_GET()
        content = make(pathlib.Path(self.directory)).encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8" if path.endswith(("/", ".html")) else "application/json")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def end_headers(self):
        if not self.like_pages:
            self.send_header("Cross-Origin-Opener-Policy", "same-origin")
            self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
            self.send_header("Cache-Control", "no-store")
            if self.path.split("?")[0].endswith(PROGRAMS):
                self.send_header("Content-Security-Policy", PROGRAM_POLICY)
        super().end_headers()


class PagesHandler(Handler):
    like_pages = True


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128  # normally 5, and a page that asks for more files at once is refused some

    def handle_error(self, request, client_address):
        if not isinstance(sys.exception(), ConnectionError):  # the browser went away: not news
            super().handle_error(request, client_address)


def make_server(port=0, like_pages=False, quiet=False, app=APP):
    base = PagesHandler if like_pages else Handler
    handler = type("H", (base,), {"log_message": lambda *args: None}) if quiet else base
    return Server(
        ("localhost", port), functools.partial(handler, directory=str(app))
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Development server for gljch.")
    parser.add_argument("--pages", action="store_true", help="behave like GitHub Pages")
    parser.add_argument("--port", type=int)
    args = parser.parse_args()
    server = make_server(args.port or (8001 if args.pages else 8000), like_pages=args.pages)
    print(f"gljch is at http://localhost:{server.server_port}  (Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
