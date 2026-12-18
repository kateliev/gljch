"""Lists every file of the website for the service worker, and packs them.

    python tools/files.py            writes app/files.json, app/all-files.json and the pages of pages.py

files.json has the hash of every file. all-files.json has all the text in them,
so that a first visit needs one download and not more than a hundred. It also
writes the pages that are made from others (pages.py).

Only for publishing, and the site's workflow does it. The development server
makes both by itself, always fresh.
"""
import hashlib
import json
import pathlib

from pages import PAGES

APP = pathlib.Path(__file__).resolve().parent.parent / "app"
PICTURES = {".png"}


def site(app):
    """Every file by its address, and its bytes: what is on the disk, except what is
    made here and what the browser looks after itself, and the pages made from others."""
    files = {path.relative_to(app).as_posix(): path for path in sorted(app.rglob("*")) if path.is_file()}
    found = {name: path.read_bytes() for name, path in files.items() if name not in {*MADE, "sw.js"}}
    return dict(sorted({**found, **{name: make(app).encode("utf-8") for name, make in PAGES.items()}}.items()))


def listing(app=APP):
    return json.dumps({name: hashlib.sha256(content).hexdigest()[:16] for name, content in site(app).items()}, indent=0)


def pack(app=APP):
    return json.dumps({name: content.decode("utf-8") for name, content in site(app).items() if pathlib.PurePath(name).suffix not in PICTURES}, ensure_ascii=False)


MADE = {"files.json": listing, "all-files.json": pack, **PAGES}

if __name__ == "__main__":
    for name, make in MADE.items():
        (APP / name).write_bytes(make(APP).encode("utf-8"))
        print(f"wrote {APP / name}")
