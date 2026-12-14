# Contributing to gljch

Contributions are welcome — bug fixes, commands, phone and browser fixes, tests,
and examples with good dares.

## License: same in, same out (no CLA)

There is **no Contributor License Agreement** to sign, and no copyright
assignment. Nobody gets special permission to take community work closed-source
later:

- **Code and documentation** are contributed and distributed under the
  [GNU Affero General Public License v3.0 or later](LICENSE) (`AGPL-3.0-or-later`).
  If anyone modifies gljch and runs it as a web service or app, they must offer
  their full source code to users under the same license.
- **Examples** in `app/interface/content/examples/` are contributed under
  [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (public domain),
  so learners can copy, remix, and sign them without restriction.

By opening a pull request, you confirm that the work is yours to contribute under
these terms.

## What gljch stays

Before proposing a feature, keep the core boundaries of the machine in mind:

- **Plain JavaScript only** — no custom language, parser, or transpiler.
- **Full-screen canvas, top-to-bottom programs** — `while (true)` never freezes
  the page, nothing clears unless `cls()` is called, and `Esc` (and the
  masthead stop button) always stops everything.
- **No platform creep** — static site, works offline, no backend, no user
  accounts, no ads, no social feeds, no scores, grades, or streaks.
- **Private by construction** — running programs cannot reach the network; what
  the camera, microphone, and motion sensors see stays on the device.

## Structure and tests

See [README.md](README.md) for how the three layers (`app/engine/`, `app/api/`,
`app/interface/`) fit together:

- Imports go one way (`engine` → `api` → `interface`), and parts inside
  `app/interface/` only import from themselves and `shared/`.
- Every public command needs an entry in `app/api/reference.json`.
- Before sending a pull request, run:

```sh
python tests/quick.py
python tests/smoke_test.py chromium firefox
```
