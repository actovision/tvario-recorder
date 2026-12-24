<p align="center">
	<img width="360" src="brand/logo/source.png" alt="TVARIO logo">
</p>

# TVARIO

TVARIO is a screen recorder from Actovision IT Solutions Pvt Ltd. Record your screen, camera and microphone, edit the recording, and share it with a link.

This repository is the complete source code of TVARIO, published under the AGPLv3 licence.

## What TVARIO includes

- **Desktop app** for macOS, Windows and Linux, written in Rust.
- **Web app** with the dashboard, share pages and API, built with Next.js and MySQL.
- **Chrome extension** for recording from the browser.
- **Command-line tool** and a **media server** that processes recordings.

There are two ways to record:

| Mode | Best for | How it works |
| --- | --- | --- |
| Instant | Quick feedback, bug reports, updates | The recording uploads while you record, and the share link is ready when you stop. |
| Studio | Demos, tutorials, polished videos | The recording is saved on your computer, opens in the editor, and is exported or shared when you are done. |

Recordings are stored in any S3-compatible storage, so the whole service can run on your own servers.

## How this repository is organised

TVARIO is built from [Cap](https://github.com/CapSoftware/Cap), an open-source screen recorder. Cap's source files are kept here exactly as Cap wrote them, and the TVARIO brand is applied on top by a script:

- `brand/brand.json` holds the brand: name, company, domains, emails and app identifiers.
- `brand/logo/` and `brand/overrides/` hold the logo and the artwork generated from it.
- `scripts/brand/apply.mjs` rewrites a copy of the sources into TVARIO.
- `scripts/brand/check.mjs` confirms that no other branding is left in what users see.

So the files in this repository still say "Cap" in many places. That is expected: you build TVARIO from a branded copy, not from this folder directly. [brand/README.md](brand/README.md) explains the overlay in full.

## Build TVARIO

You need:

- Node.js 24 or newer
- Bun 1.4.4
- Rust, installed with [rustup](https://rustup.rs)
- Docker, to run the web app and its services

Clone the repository into a folder named `tvario-source`. The scripts create the branded copy next to it, in a folder named `tvario-recorder`.

```bash
git clone https://github.com/actovision/tvario-recorder.git tvario-source
cd tvario-source
```

Create the branded copy:

```bash
git worktree add ../tvario-recorder HEAD
cd ../tvario-recorder && bun install --frozen-lockfile && cd -
node scripts/brand/apply.mjs --root ../tvario-recorder
node scripts/brand/check.mjs --root ../tvario-recorder
```

`check.mjs` exits with an error if any other branding is still visible to users.

## Run it on your machine

`brand/local/stack.sh` runs the web app, database, storage and media server in Docker, from the branded copy.

```bash
brand/local/stack.sh build-web        # compile the web app and package it
brand/local/stack.sh up -d            # start everything
brand/local/stack.sh logs -f cap-web  # follow the web server log
brand/local/stack.sh down             # stop; your data is kept
```

- The web app is at `http://localhost:3100`.
- Email is not set up, so the sign-in code is printed in the web server log. After entering your email on the sign-in page, read it with `brand/local/stack.sh logs cap-web 2>&1 | grep "Code:" | tail -1`.
- This setup uses well-known default passwords and listens on your machine only. Do not expose it to a network as it is.

To try the Chrome extension, run `node brand/local/build-extension.mjs` and load `../tvario-recorder/apps/chrome-extension/dist-local` in Chrome from `chrome://extensions`, with Developer mode on, using "Load unpacked".

Building the desktop app and the command-line tool is covered in [brand/README.md](brand/README.md).

## Repository map

| Path | What lives there |
| --- | --- |
| `brand/` | The TVARIO brand, its artwork and the local Docker setup |
| `scripts/brand/` | The scripts that apply and check the brand, and that take updates from Cap |
| `apps/desktop-gpui` | Desktop app |
| `apps/web` | Web app: dashboard, sharing, API and sign-in |
| `apps/chrome-extension` | Chrome extension |
| `apps/cli` | Command-line tool |
| `apps/media-server` | Media processing service used by the web app |
| `packages/*` | Shared TypeScript packages: database, interface components, backend services |
| `crates/*` | Rust crates for recording, capture, audio, encoding, rendering and export |

## Licence

TVARIO is a modified version of [Cap](https://github.com/CapSoftware/Cap), copyright © 2023-present Cap Software, Inc. `brand/upstream-base` records the Cap commit it is based on. TVARIO is distributed under the same terms as Cap:

- Code in the `cap-camera*` and `scap-*` crate families is licensed under the MIT License. See [licenses/LICENSE-MIT](licenses/LICENSE-MIT).
- Third-party components are licensed under the original licence provided by their owner.
- Everything else, including the changes made for TVARIO, is available under the AGPLv3 licence as defined in [LICENSE](LICENSE).
