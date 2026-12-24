#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	classify,
	copyOverrides,
	isRewritable,
	listFiles,
	loadBrand,
	MARKER,
	readText,
	transform,
} from "./lib.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
	const index = args.indexOf(name);
	return index === -1 ? null : args[index + 1];
};

const here = path.dirname(fileURLToPath(import.meta.url));
const configRoot = path.resolve(here, "..", "..");
const root = path.resolve(option("--root") ?? configRoot);
const dryRun = flag("--dry-run");
const reportPath = option("--report");

if (flag("--help")) {
	console.log(
		[
			"Usage: node scripts/brand/apply.mjs [--root <checkout>] [--dry-run] [--report <file>]",
			"",
			"Rewrites a pristine checkout into the brand described by brand/brand.json.",
			"  --root     checkout to rewrite (default: this repository)",
			"  --dry-run  count the changes without writing any file",
			"  --report   write every replaced brand word with its context to a file",
		].join("\n"),
	);
	process.exit(0);
}

const brand = loadBrand(configRoot);
const marker = path.join(root, MARKER);
if (fs.existsSync(marker) && !dryRun) {
	console.error(
		`${root} was already rewritten (${MARKER} exists). The overlay only runs on pristine sources: restore the checkout with \`git checkout -- . && rm ${MARKER}\`, then run it again.`,
	);
	process.exit(1);
}

const totals = {};
const notes = [];
let changed = 0;
let editorial = 0;

for (const file of listFiles(root)) {
	const kind = classify(file);
	if (kind === "editorial") editorial += 1;
	if (kind !== "product" || !isRewritable(file)) continue;
	const text = readText(root, file);
	if (text === null) continue;
	const fileNotes = reportPath ? [] : null;
	const result = transform(root, file, text, brand, fileNotes);
	if (fileNotes?.length) {
		notes.push(`${file}\n${fileNotes.map((note) => `    ${note}`).join("\n")}`);
	}
	if (result.text === text) continue;
	changed += 1;
	for (const [name, count] of Object.entries(result.counts)) {
		totals[name] = (totals[name] ?? 0) + count;
	}
	if (!dryRun) fs.writeFileSync(path.join(root, file), result.text);
}

const overrides = copyOverrides(configRoot, root, brand, dryRun);

if (!dryRun) {
	fs.writeFileSync(
		marker,
		`${JSON.stringify({ name: brand.name, domain: brand.domain }, null, "\t")}\n`,
	);
}
if (reportPath) fs.writeFileSync(reportPath, `${notes.join("\n\n")}\n`);

console.log(
	`${dryRun ? "Would rewrite" : "Rewrote"} ${changed} files as "${brand.name}" (${brand.domain}).`,
);
for (const [name, count] of Object.entries(totals).sort(
	(a, b) => b[1] - a[1],
)) {
	console.log(`  ${String(count).padStart(6)}  ${name}`);
}
console.log(`  ${String(overrides.length).padStart(6)}  override files copied`);
console.log(
	`Left untouched: ${editorial} files of Cap's own marketing and legal content.`,
);
console.log("Next: node scripts/brand/check.mjs");
