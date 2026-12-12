"""Lists every file of the website for the service worker, and packs them.

    python tools/files.py            writes app/files.json and app/all-files.json

files.json has the hash of every file. all-files.json has all the text in them,
so that a first visit needs one download and not more than a hundred.

Only for publishing, and the site's workflow does it. The development server
makes both by itself, always fresh.
"""
import hashlib
import json
import pathlib

APP = pathlib.Path(__file__).resolve().parent.parent / "app"
PICTURES = {".png"}


def site(app):
    """Every file by its address, except what is made here, and what the browser looks after itself."""
    files = {path.relative_to(app).as_posix(): path for path in sorted(app.rglob("*")) if path.is_file()}
    return {name: path for name, path in files.items() if name not in {*MADE, "sw.js"}}


def listing(app=APP):
    return json.dumps({name: hashlib.sha256(path.read_bytes()).hexdigest()[:16] for name, path in site(app).items()}, indent=0)


def pack(app=APP):
    return json.dumps({name: path.read_bytes().decode("utf-8") for name, path in site(app).items() if path.suffix not in PICTURES}, ensure_ascii=False)


MADE = {"files.json": listing, "all-files.json": pack}

if __name__ == "__main__":
    for name, make in MADE.items():
        (APP / name).write_bytes(make().encode("utf-8"))
        print(f"wrote {APP / name}")
