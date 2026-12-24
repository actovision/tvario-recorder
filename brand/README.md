# Brand overlay

This repository is a modified version of [Cap](https://github.com/CapSoftware/Cap). The sources stay as Cap wrote them, so Cap's updates apply cleanly. The brand is applied on top by a script, from one config file.

## Files

- `upstream-base`: the Cap commit this repository is based on. `scripts/brand/update.sh` reads and updates it.
- `brand.json`: the brand. Name, legal company name, domains, support and admin email, desktop identifiers, interface colours.
- `logo/source.png`: the logo, mark on the left and wordmark on the right, on a white background.
- `artwork.json` and most of `overrides/`: generated from the logo by `node scripts/brand/artwork.mjs`. Run it again after changing the logo, and commit what it writes. `logo/preview.png` shows the result.
- `overrides/`: files copied over the checkout as they are, at the same path as the Cap file they replace. Files you add by hand sit next to the generated ones.
- `../scripts/brand/apply.mjs`: rewrites a checkout into your brand.
- `../scripts/brand/check.mjs`: lists any Cap branding still left.

## Use

Build a branded copy in a separate folder so this checkout stays clean:

```bash
git worktree add ../tvario-recorder HEAD
cd ../tvario-recorder && bun install --frozen-lockfile && cd -
node scripts/brand/apply.mjs --root ../tvario-recorder
node scripts/brand/check.mjs --root ../tvario-recorder
```

Build the apps from the branded folder:

```bash
cd ../tvario-recorder
NEXT_PUBLIC_DOCKER_BUILD=true NEXT_PUBLIC_WEB_URL=http://localhost:3000 bun run build:web
bun run --cwd apps/chrome-extension build
node scripts/setup.js && node scripts/bundle-gpui.mjs aarch64-apple-darwin
```

The desktop app and the CLI need the full Xcode app on macOS, not only the Command Line Tools, plus Rust 1.88 and 1.95 (`rustup` installs both on demand). `check.mjs` exits with an error while any user-visible Cap branding remains, so it can gate a release.

To change the brand, edit `brand.json`, recreate the branded folder and run the two commands again. The script only runs on unmodified sources and refuses a folder it has already rewritten.

## Running everything on this machine

`brand/local/stack.sh` runs the web app, database, storage and media server in Docker from the branded copy. It wraps `docker compose`, so the usual subcommands work.

```bash
brand/local/stack.sh build-web        # compile the web app on the Mac and package it
brand/local/stack.sh up -d            # start everything
brand/local/stack.sh logs -f cap-web  # follow the web server log
brand/local/stack.sh down             # stop (data is kept in Docker volumes)
```

- The web app is at `http://localhost:3100`. Set `LOCAL_PORT` to use another port, then run `build-web` again, because the address is compiled into the pages.
- Storage is at `http://localhost:9000`. Every port is bound to this machine only, and the passwords are the well-known defaults from `docker-compose.yml`, so do not expose this stack to a network.
- Docker names follow the brand: the lower-cased `name` from `brand.json` (`tvario` for TVARIO) names the Compose project, the containers (`tvario-web`, `tvario-mysql`, `tvario-minio`, `tvario-media-server`), the images, the volumes (`tvario-mysql-data`, `tvario-minio-data`) and the network. Set `STACK_NAME` to use another prefix. Inside Compose the services keep Cap's keys, so `stack.sh` subcommands take `cap-web`, `mysql`, `minio` and `media-server`.
- Email is not configured, so sign-in codes are printed in the web server log. After entering your email on the sign-in page, read the code with `brand/local/stack.sh logs cap-web 2>&1 | grep "Code:" | tail -1`.
- The web app is compiled on the Mac, not inside Docker, because the compile needs more memory than a default Docker Desktop has. The image swaps in the Linux builds of `sharp` and `ffmpeg-static`.
- Point the desktop app at the local server in Settings, under the server URL, or put `{"general_settings":{"serverUrl":"http://localhost:3100"}}` in `~/Library/Application Support/<bundle id>/store` before its first launch.
- `node brand/local/build-extension.mjs` builds a local Chrome extension into `apps/chrome-extension/dist-local` of the branded copy. It defaults to the local server and carries a fixed public key, so its extension ID never changes. The key and ID are kept in `brand/local/extension-key.json`, and `stack.sh` passes the ID to the web app, which refuses sign-in from any other extension. Load the folder in Chrome from `chrome://extensions` with Developer mode on, using Load unpacked.
- Outside Vercel the web app logs `Rate limit check failed` warnings and falls back to its built-in limiter. Cap does the same when self-hosted.

## Taking Cap's updates

This repository does not carry Cap's commit history. `upstream-base` records the Cap commit it is based on, and `scripts/brand/update.sh` brings in everything Cap changed since then as one change:

```bash
scripts/brand/update.sh
git commit -m "Update to Cap <commit>"
```

The script stages the changes and updates `upstream-base`; it stops for you to resolve conflicts if Cap changed a file this repository also changed. Do not use `git merge upstream/main`: it would pull Cap's whole history into this one. Afterwards, recreate the branded copy and build again.

Pushing to `upstream` is disabled.

## What the script changes

- The product name in text users see: string literals, JSX text, regular expressions, translations, docs, app manifests and installer files. Code identifiers, comments, file names, package names and crate names are left alone.
- `cap.so` and `cap.link` addresses, `so.cap.*` application identifiers, the `cap-desktop://` link scheme, the update feed and links to the source repository.
- The hard-coded admin account (`richie@cap.so` in Cap) becomes `adminEmail`. Whoever owns that mailbox can use the staff-only tools, so set it to an address you control.

`name` may have spaces. `desktop.binaryName` may not: it names the executable (`KapthaStudio`, `KapthaStudio.exe`, `/usr/bin/KapthaStudio`), while the app bundle, windows and installers carry `name`. Linux and Windows packaging with a two-word name has not been built or tested.

`domain` and `shareDomain` must be two separate domains, as `cap.so` and `cap.link` are: the app tells short links apart from its own pages by host name.

Marketing and docs pages are renamed mechanically. Their claims, prices and comparisons still describe Cap, so review them before you publish any.

## Logo and artwork

`artwork.mjs` cuts the logo out of its white background and writes the favicons, app icons (`.icns`, `.ico`, PNG sizes), extension icons, menu-bar icon, share image and the logo files the desktop app loads. Logos drawn inline in code are replaced by `apply.mjs`: the mark and accent as an embedded image, and the wordmark as a mask filled with the text colour of the page, so it follows light and dark themes.

The logo is embedded as a PNG because the source is a PNG. A vector original would stay sharp at any size; swapping it in means changing `artwork.mjs`.

Not generated: the macOS disk-image background and the two Windows installer bitmaps (`check.mjs` lists them), and Cap's marketing and store-listing images.

## Interface colours

`colors` in `brand.json` replaces Cap's blue in the web app, the shared interface components and the Chrome extension. Leave it out to keep Cap's blue.

- `name`: what the colour is called in text, such as `violet`. The organisation settings say "Share pages and embeds use <brand> <name>."
- `scale`: twelve steps, lightest first, in place of the numbered blue scale (`bg-blue-9`, `var(--blue-9)`). Step 9 is the solid brand colour, 10 its hover, 11 and 12 are for text.
- `shades`: 50 to 950, in place of Tailwind's blue (`bg-blue-600`, `text-blue-500`). White text has to stay readable on 600 and darker.
- `replace`: exact colours of Cap's to swap for yours wherever they are written out, such as Cap's brand blue `#4785ff`.

Colours people pick for their own content are left alone: folder colours, avatar colours and drawing tools stay as Cap has them. So does the desktop app's Rust code; its colours have not been changed or checked.

## Edits to Cap's code

`apply.mjs` also makes a few exact edits, listed in `PATCHES` in `scripts/brand/lib.mjs`. Each one stops the run with an error if Cap changes the code it targets.

- The dashboard footer shows `legalName` and an About link. The dialog it opens (`overrides/.../Navbar/BrandAbout.tsx`) says the product is based on Cap, shows Cap's copyright, and links to `sourceRepo` and the licence. AGPLv3 asks for the copyright notice, a notice that the work was modified and an offer of the source, so keep the dialog reachable unless a lawyer tells you otherwise.
- Public share pages get a footer line with `legalName` and a "Source code" link to `sourceRepo` (`overrides/.../s/[videoId]/_components/BrandSourceNotice.tsx`). People who only watch a recording are users too, so they are offered the source as well.
- The share page header no longer shows signed-out visitors the Download, Blog and Pricing links. They lead to Cap's marketing site, which is not served. Log in and the sign-up button stay.
- "Cap Software, Inc." becomes `legalName` everywhere else, except the copyright line in the desktop About box.
- Removed from the dashboard: the signed HIPAA agreement add-on, the compliance card (SOC 2, ISO 27001, HIPAA) and two tiles of the upgrade dialog (commercial licence, compliance). They state Cap's certifications and offers, not yours.
- The speech dictionary's built-in spellings that sound like "Cap" are dropped.

## What it leaves alone

- HTTP header names such as `X-Cap-Desktop-Version` and `Cap-Signature`, the `cap` command, `CAP_*` environment variables and the `.cap` project file type. They are protocol names shared between the apps.
- Cap's blog, changelog, testimonials, about page and legal pages (terms, privacy, DPA). They are Cap's own statements and need replacing with yours. The marketing site is not served unless `NEXT_PUBLIC_IS_CAP` is `true`.

## Tests that fail after the overlay

These pin Cap's exact name or text and fail for any other brand. Everything else in the web and extension suites passes.

- `regular-mcp-unchanged.test.ts`: compares a hash of the tool descriptions.
- `meetings-schemas.test.ts`: one case builds an 8,000 character string from the name.
- `canonical-urls.test.ts`: one case reads the blog, which is not rewritten.
- `cap-i18n-build` `pseudo_locale_accents_pads_and_keeps_placeholders`: compares accented text.
- `sso-settings.test.ts` and `billing-page.test.ts`: look for the HIPAA and compliance cards the overlay removes.
- `license-redeem.test.ts`: one case can fail by coincidence. A redeem link with no key, stripped of punctuation, is 30 characters for some domains, which is the length of a key.

Two more fail on unmodified sources too: `share-stage-identity.test.ts` under Node 26, which the repo does not target (it expects Node 24), and `cap-friday-existing.test.ts` once Cap's Black Friday offer has ended.
## Licence

Cap is licensed under AGPLv3 (`LICENSE`). This fork stays under AGPLv3: keep Cap's copyright and licence notices, and offer the source of the version you run to everyone who uses it, including users of a hosted service. Set `sourceRepo` in `brand.json` to where that source is published.
