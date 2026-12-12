"""Development server for gljch.

    python tools/serve.py            http://localhost:8000
    python tools/serve.py --pages    http://localhost:8001, the way GitHub Pages serves it

The normal mode sends the COOP/COEP headers that make wait() a real sleep, and
tells the browser to cache nothing. --pages sends neither, so the service
worker has to do the job, as it does on GitHub Pages.
"""
import argparse
import functools
import http.server
import pathlib
import sys

APP = pathlib.Path(__file__).resolve().parent.parent / "app"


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

    def end_headers(self):
        if not self.like_pages:
            self.send_header("Cross-Origin-Opener-Policy", "same-origin")
            self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
            self.send_header("Cache-Control", "no-store")
        super().end_headers()


class PagesHandler(Handler):
    like_pages = True


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128  # normally 5, and a page that asks for more files at once is refused some

    def handle_error(self, request, client_address):
        if not isinstance(sys.exception(), ConnectionError):  # the browser went away: not news
            super().handle_error(request, client_address)


def make_server(port=0, like_pages=False, quiet=False):
    base = PagesHandler if like_pages else Handler
    handler = type("H", (base,), {"log_message": lambda *args: None}) if quiet else base
    return Server(
        ("localhost", port), functools.partial(handler, directory=str(APP))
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
