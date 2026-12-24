#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	classify,
	hasArtworkSignature,
	isArtworkFile,
	isMarketingImage,
	isRewritable,
	listFiles,
	loadBrand,
	MARKER,
	overridePaths,
	readText,
	residuals,
} from "./lib.mjs";

const args = process.argv.slice(2);
const option = (name) => {
	const index = args.indexOf(name);
	return index === -1 ? null : args[index + 1];
};

const here = path.dirname(fileURLToPath(import.meta.url));
const configRoot = path.resolve(here, "..", "..");
const root = path.resolve(option("--root") ?? configRoot);
const verbose = args.includes("--verbose");
const reportPath = option("--report");

const LABELS = {
	word: 'The word "Cap" in text users can see',
	domain: "cap.so / cap.link addresses",
	"bundle-id": "so.cap.* application identifiers",
	"deep-link-scheme": "cap-desktop:// links",
	"updater-endpoint": "Cap's desktop update feed",
	"updater-pubkey": "Cap's update signing key",
	"source-repo": "Links to Cap's source repository",
	"legal-entity":
		'"Cap Software" kept: copyright notices and names nobody sees',
	protocol: "Protocol names kept on purpose (X-Cap-* headers and similar)",
};
const BLOCKING = new Set([
	"word",
	"domain",
	"bundle-id",
	"deep-link-scheme",
	"updater-endpoint",
	"source-repo",
]);

const phrases = loadBrand(configRoot).protectedPhrases ?? [];
const overridden = overridePaths(configRoot);
const byType = new Map();
const artwork = [];
let editorial = 0;
let marketingImages = 0;

for (const file of listFiles(root)) {
	const kind = classify(file);
	if (kind === "editorial") editorial += 1;
	if (kind !== "product") continue;
	if (isMarketingImage(file)) {
		marketingImages += 1;
		continue;
	}
	if (isArtworkFile(file) && !overridden.has(file)) {
		artwork.push(file);
		continue;
	}
	if (!isRewritable(file)) continue;
	const text = readText(root, file);
	if (text === null) continue;
	if (hasArtworkSignature(text) && !overridden.has(file)) artwork.push(file);
	for (const hit of residuals(root, file, text, phrases)) {
		const list = byType.get(hit.type) ?? [];
		list.push({ file, ...hit });
		byType.set(hit.type, list);
	}
}

const lines = [];
const applied = fs.existsSync(path.join(root, MARKER));
lines.push(
	applied
		? `Checked ${root} (brand overlay applied).`
		: `Checked ${root} (pristine Cap sources: run scripts/brand/apply.mjs first).`,
);
lines.push("");

let blocking = 0;
for (const [type, label] of Object.entries(LABELS)) {
	const hits = byType.get(type) ?? [];
	const files = new Set(hits.map((hit) => hit.file)).size;
	if (BLOCKING.has(type)) blocking += hits.length;
	lines.push(
		`${String(hits.length).padStart(6)}  ${label}${hits.length ? ` (${files} files)` : ""}`,
	);
}
lines.push(
	`${String(artwork.length).padStart(6)}  Cap logo and icon files without a replacement in brand/overrides`,
);
lines.push(
	`${String(editorial).padStart(6)}  files of Cap's own marketing and legal content (not rewritten)`,
);
lines.push(
	`${String(marketingImages).padStart(6)}  Cap marketing and store-listing images (replace before publishing)`,
);

const detail = [];
for (const [type, label] of Object.entries(LABELS)) {
	const hits = byType.get(type) ?? [];
	if (!hits.length) continue;
	detail.push("", `## ${label}`);
	for (const hit of hits) {
		detail.push(`${hit.file}:${hit.line}  ${hit.text}`);
	}
}
if (artwork.length) {
	detail.push("", "## Cap logo and icon files", ...artwork);
}

if (reportPath) {
	fs.writeFileSync(reportPath, `${[...lines, ...detail].join("\n")}\n`);
	lines.push("", `Full list written to ${reportPath}`);
} else if (verbose) {
	lines.push(...detail);
} else {
	lines.push("", "Run with --verbose or --report <file> to list every line.");
}

console.log(lines.join("\n"));
process.exit(applied && blocking > 0 ? 1 : 0);
