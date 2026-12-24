#!/usr/bin/env node
import { createHash, generateKeyPairSync } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..");
const branded = path.resolve(
	process.env.BRANDED_DIR ?? path.join(repoRoot, "..", "tvario-recorder"),
);
const extensionDir = path.join(branded, "apps", "chrome-extension");
const outDir = path.join(extensionDir, "dist-local");
const serverUrl = `http://localhost:${process.env.LOCAL_PORT ?? "3100"}`;
const keyFile = path.join(here, "extension-key.json");

if (!fs.existsSync(path.join(branded, ".brand-applied"))) {
	console.error(
		`${branded} is not a branded copy; run scripts/brand/apply.mjs first`,
	);
	process.exit(1);
}

const brand = JSON.parse(
	fs.readFileSync(path.join(repoRoot, "brand", "brand.json"), "utf8"),
);

export function extensionIdFor(publicKey) {
	const digest = createHash("sha256")
		.update(Buffer.from(publicKey, "base64"))
		.digest("hex")
		.slice(0, 32);
	return [...digest]
		.map((nibble) => String.fromCharCode(97 + Number.parseInt(nibble, 16)))
		.join("");
}

function loadKey() {
	if (fs.existsSync(keyFile)) {
		return JSON.parse(fs.readFileSync(keyFile, "utf8"));
	}
	const { publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
	const encoded = publicKey
		.export({ type: "spki", format: "der" })
		.toString("base64");
	const key = { publicKey: encoded, extensionId: extensionIdFor(encoded) };
	fs.writeFileSync(keyFile, `${JSON.stringify(key, null, "\t")}\n`);
	return key;
}

const replacements = [
	{
		file: "src/shared/storage.ts",
		from: `const PRODUCTION_API_BASE_URL = "https://${brand.domain}";`,
		to: `const PRODUCTION_API_BASE_URL = "${serverUrl}";`,
		applied: false,
	},
	{
		file: "src/shared/page-nav.ts",
		from: `: "https://${brand.domain}/dashboard";`,
		to: `: "${serverUrl}/dashboard";`,
		applied: false,
	},
];

const localServer = {
	name: "local-server-defaults",
	enforce: "pre",
	transform(code, id) {
		const file = id.split("?")[0].split(path.sep).join("/");
		const replacement = replacements.find((entry) =>
			file.endsWith(`/apps/chrome-extension/${entry.file}`),
		);
		if (!replacement) return null;
		if (!code.includes(replacement.from)) {
			this.error(`${replacement.file} no longer contains: ${replacement.from}`);
		}
		replacement.applied = true;
		return code.replace(replacement.from, replacement.to);
	},
};

const require = createRequire(path.join(extensionDir, "package.json"));
const viteEntry = path.join(
	path.dirname(require.resolve("vite/package.json")),
	"dist",
	"node",
	"index.js",
);
const vite = await import(pathToFileURL(viteEntry).href);

fs.rmSync(outDir, { recursive: true, force: true });
process.chdir(extensionDir);

for (const configFile of [
	"vite.config.ts",
	"vite.content.config.ts",
	"vite.content-overlay.config.ts",
]) {
	const loaded = await vite.loadConfigFromFile(
		{ command: "build", mode: "production" },
		path.join(extensionDir, configFile),
		extensionDir,
	);
	await vite.build(
		vite.mergeConfig(loaded.config, {
			root: extensionDir,
			configFile: false,
			logLevel: "warn",
			plugins: [localServer],
			build: { outDir },
		}),
	);
}

const missed = replacements.filter((entry) => !entry.applied);
if (missed.length) {
	console.error(
		`The local server address was not applied to: ${missed.map((entry) => entry.file).join(", ")}`,
	);
	process.exit(1);
}

const key = loadKey();
const manifestFile = path.join(outDir, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
manifest.key = key.publicKey;
fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, "\t")}\n`);

console.log(`Built ${outDir}`);
console.log(`Server: ${serverUrl}`);
console.log(`Extension ID: ${key.extensionId}`);
