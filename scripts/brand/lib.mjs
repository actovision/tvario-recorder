import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

export const MARKER = ".brand-applied";

const IN_SCOPE = [
	"apps/web/",
	"apps/desktop-gpui/",
	"apps/cli/",
	"apps/chrome-extension/",
	"packages/",
	"crates/",
	"packaging/",
	"scripts/",
	"docker-compose.yml",
	"docker-compose.template.yml",
	"docker-compose.coolify.yml",
];

const SKIP = [
	/^scripts\/brand\//,
	/^packages\/database\/migrations\//,
	/^crates\/workspace-hack\//,
	/(^|\/)(Cargo\.lock|bun\.lock|package-lock\.json)$/,
	/\.snap$/,
	/\.patch$/,
];

const EDITORIAL = [
	/^apps\/web\/content\/(blog|blog-content|changelog)(\/|\.json$)/,
	/^apps\/web\/components\/blog\//,
	/^apps\/web\/utils\/blog/,
	/^apps\/web\/data\/testimonials\.ts$/,
	/^apps\/web\/components\/(pages\/(HomePage|HomeTwo)|ui)\/Testimonials\.tsx$/,
	/^apps\/web\/components\/pages\/(TestimonialsPage|TermsPage)\.tsx$/,
	/^apps\/web\/components\/pages\/about\//,
	/^apps\/web\/app\/\(site\)\/(about|blog|changelog|testimonials|terms|privacy|dpa)\//,
];

const ARTWORK_FILES = [
	/^apps\/desktop-gpui\/icons\//,
	/^apps\/desktop-gpui\/assets\/(dock-icon\.png$|tray\/tray-default-icon\.png$|icons\/logo)/,
	/^apps\/desktop-gpui\/packaging\/(macos\/dmg-background\.png|windows\/nsis-.*\.bmp)$/,
	/^apps\/chrome-extension\/public\/icons\//,
	/^apps\/web\/public\/(favicon[^/]*|android-chrome-[^/]*|apple-touch-icon\.png|mstile-[^/]*|safari-pinned-tab\.svg|og\.png|cap-icon\.svg|cap-logo\.png)$/,
	/^crates\/rendering\/assets\/watermark\.svg$/,
];

const MARKETING_IMAGES = [
	/^apps\/chrome-extension\/store-assets\//,
	/^apps\/web\/public\/(cap-emoji-banner\.png|cap-team-film\.jpeg|landing-[^/]*)$/,
];

const ARTWORK_SIGNATURE = /M58\.416 30\.448|M20 36c8\.837|8\.837 0 16-7\.163/;

const CODE_TS = new Set([
	".ts",
	".tsx",
	".mts",
	".cts",
	".js",
	".jsx",
	".mjs",
	".cjs",
]);
const PROSE = new Set([
	".html",
	".strings",
	".plist",
	".nsh",
	".desktop",
	".xml",
	".webmanifest",
	".sh",
	".ps1",
	".cmd",
	".yml",
	".yaml",
	".conf",
	".svg",
]);
const PROSE_MARKDOWN = [
	/^apps\/chrome-extension\/STORE_LISTING\.md$/,
	/^apps\/cli\/skill\//,
	/^apps\/web\/content\/(docs|guides)\/.*\.mdx?$/,
	/^apps\/web\/public\/llms(-full)?\.txt$/,
];
const TOKENS_ONLY = new Set([
	".toml",
	".css",
	".md",
	".mdx",
	".py",
	".txt",
	".sql",
	".swift",
	".c",
	".h",
	".wgsl",
	".ics",
	"",
]);
const JSON_VALUES_EXCLUDED =
	/(^|\/)(package\.json|tsconfig[^/]*\.json|biome\.json|components\.json|vercel\.json)$/;

const SAFE_VALUE = /^[A-Za-z0-9 ._,+@/:-]+$/;

export function loadArtwork(root) {
	const file = path.join(root, "brand", "artwork.json");
	return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

export function loadBrand(root) {
	const file = path.join(root, "brand", "brand.json");
	const brand = JSON.parse(fs.readFileSync(file, "utf8"));
	brand.artwork = loadArtwork(root);
	const errors = [];
	const need = (label, value, pattern) => {
		if (typeof value !== "string" || !value) {
			errors.push(`${label} is required`);
		} else if (!(pattern ?? SAFE_VALUE).test(value)) {
			errors.push(`${label} has characters that are not allowed: ${value}`);
		}
	};
	const host = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
	need("name", brand.name, /^[A-Za-z0-9][A-Za-z0-9 .+-]*$/);
	need("legalName", brand.legalName, /^[A-Za-z0-9][A-Za-z0-9 .,&-]*$/);
	need("recordingNoun.singular", brand.recordingNoun?.singular);
	need("recordingNoun.plural", brand.recordingNoun?.plural);
	need("domain", brand.domain, host);
	need("shareDomain", brand.shareDomain, host);
	need("supportEmail", brand.supportEmail, /^[A-Za-z0-9._+-]+@[a-z0-9.-]+$/);
	need("adminEmail", brand.adminEmail, /^[A-Za-z0-9._+-]+@[a-z0-9.-]+$/);
	need("links.discord", brand.links?.discord, /^[A-Za-z0-9._/-]+$/);
	need(
		"sourceRepo",
		brand.sourceRepo,
		/^[a-z0-9.-]+\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/,
	);
	need(
		"desktop.bundleIdPrefix",
		brand.desktop?.bundleIdPrefix,
		/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/,
	);
	need("desktop.binaryName", brand.desktop?.binaryName, /^[A-Za-z0-9._-]+$/);
	need(
		"desktop.deepLinkScheme",
		brand.desktop?.deepLinkScheme,
		/^[a-z][a-z0-9+.-]*$/,
	);
	need(
		"desktop.updater.crabnebulaApp",
		brand.desktop?.updater?.crabnebulaApp,
		/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/,
	);
	const pubkey = brand.desktop?.updater?.pubkey ?? "";
	if (pubkey && !/^[A-Za-z0-9+/=]+$/.test(pubkey)) {
		errors.push("desktop.updater.pubkey must be base64");
	}
	for (const [from, to] of Object.entries(brand.hosts ?? {})) {
		if (!host.test(from) || !host.test(to)) {
			errors.push(`hosts entry is not a host name: ${from} -> ${to}`);
		}
	}
	if (
		brand.shareDomain === brand.domain ||
		brand.shareDomain?.endsWith(`.${brand.domain}`)
	) {
		errors.push(
			"shareDomain must be a separate domain from domain: short links and the app tell each other apart by host name",
		);
	}
	if (brand.colors) {
		const hex = /^#[0-9a-f]{6}$/;
		const { name, scale, shades, replace } = brand.colors;
		if (typeof name !== "string" || !/^[a-z][a-z ]*$/.test(name)) {
			errors.push(
				'colors.name is required: the colour in lower-case words, like "violet"',
			);
		}
		if (
			!Array.isArray(scale) ||
			scale.length !== 12 ||
			!scale.every((value) => hex.test(value))
		) {
			errors.push(
				"colors.scale must be 12 lower-case hex colours, lightest first",
			);
		}
		if (
			!shades ||
			COLOR_SHADES.some((shade) => !hex.test(shades[shade] ?? ""))
		) {
			errors.push(
				`colors.shades needs a lower-case hex colour for each of ${COLOR_SHADES.join(", ")}`,
			);
		}
		for (const [from, to] of Object.entries(replace ?? {})) {
			if (!hex.test(from) || !hex.test(to)) {
				errors.push(
					`colors.replace entry is not a pair of lower-case hex colours: ${from} -> ${to}`,
				);
			}
		}
	}
	if (errors.length) {
		throw new Error(`brand/brand.json is invalid:\n  ${errors.join("\n  ")}`);
	}
	return brand;
}

export function listFiles(root) {
	return execFileSync("git", ["ls-files", "-z"], {
		cwd: root,
		maxBuffer: 256 * 1024 * 1024,
	})
		.toString("utf8")
		.split("\0")
		.filter(Boolean);
}

export function classify(file) {
	if (!IN_SCOPE.some((prefix) => file === prefix || file.startsWith(prefix))) {
		return "out";
	}
	if (SKIP.some((pattern) => pattern.test(file))) return "skip";
	if (EDITORIAL.some((pattern) => pattern.test(file))) return "editorial";
	return "product";
}

export function isMarketingImage(file) {
	return MARKETING_IMAGES.some((pattern) => pattern.test(file));
}

export function isArtworkFile(file) {
	return ARTWORK_FILES.some((pattern) => pattern.test(file));
}

export function hasArtworkSignature(text) {
	return ARTWORK_SIGNATURE.test(text);
}

function kindOf(file) {
	const ext = path.extname(file).toLowerCase();
	if (CODE_TS.has(ext)) return "ts";
	if (ext === ".rs") return "rust";
	if (ext === ".json") {
		return JSON_VALUES_EXCLUDED.test(file) ? "tokens" : "json";
	}
	if (ext === ".toml") {
		return file.startsWith("apps/desktop-gpui/locales/") ? "toml" : "tokens";
	}
	if (PROSE_MARKDOWN.some((pattern) => pattern.test(file))) return "prose";
	if (PROSE.has(ext)) return "prose";
	if (TOKENS_ONLY.has(ext) || path.basename(file) === "Dockerfile") {
		return "tokens";
	}
	return "binary";
}

export function readText(root, file) {
	const buffer = fs.readFileSync(path.join(root, file));
	if (buffer.subarray(0, 8192).includes(0)) return null;
	const text = buffer.toString("utf8");
	return text.includes("�") ? null : text;
}

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const CAP_PUBKEY =
	"dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEUyOTAzOTdFNzJFQkRFOTMKUldTVDN1dHlmam1RNHFXb1VYTXlrQk1iMFFkcjN0YitqZlA5WnZNY0ZtQ1dvM1dxK211M3VIYUQK";

const HOST_START = "(?:(?<=%[0-9A-Fa-f]{2})|(?<![A-Za-z0-9_.-]))";
const HOST_END = "(?![A-Za-z0-9_-])";

function tokenRules(brand) {
	const [, owner, repo] = brand.sourceRepo.split("/");
	const rules = [];
	for (const [from, to] of Object.entries(brand.hosts ?? {})) {
		rules.push({
			name: "host",
			pattern: new RegExp(`${HOST_START}${escapeRegExp(from)}${HOST_END}`, "g"),
			replace: () => to,
		});
	}
	rules.push(
		{
			name: "legal-entity",
			pattern:
				/(?<!present )(?<!&copy; )(?<![A-Za-z0-9_-])Cap Software(?:, Inc\.(?=[^A-Za-z0-9]|$)|(?= <))/g,
			replace: () => brand.legalName,
		},
		{
			name: "admin-email",
			pattern: new RegExp(
				`(?<![A-Za-z0-9._+-])richie@cap\\.so${HOST_END}`,
				"g",
			),
			replace: () => brand.adminEmail,
		},
		{
			name: "domain",
			pattern: /(?<![A-Za-z0-9_-])cap(\\{1,2})\.so(?![A-Za-z0-9_-])/g,
			replace: (_match, slashes) => brand.domain.replaceAll(".", `${slashes}.`),
		},
		{
			name: "share-domain",
			pattern: /(?<![A-Za-z0-9_-])cap(\\{1,2})\.link(?![A-Za-z0-9_-])/g,
			replace: (_match, slashes) =>
				brand.shareDomain.replaceAll(".", `${slashes}.`),
		},
		{
			name: "support-email",
			pattern: new RegExp(`(?<![A-Za-z0-9._+-])hello@cap\\.so${HOST_END}`, "g"),
			replace: () => brand.supportEmail,
		},
		{
			name: "discord-link",
			pattern: new RegExp(
				`${HOST_START}cap\\.link/discord(?![A-Za-z0-9_-])`,
				"g",
			),
			replace: () => brand.links.discord,
		},
		{
			name: "domain",
			pattern: new RegExp(
				`${HOST_START}(\\.?(?:[a-z0-9-]+\\.)*)cap\\.so${HOST_END}`,
				"g",
			),
			replace: (_match, sub) => `${sub}${brand.domain}`,
		},
		{
			name: "share-domain",
			pattern: new RegExp(
				`${HOST_START}(\\.?(?:[a-z0-9-]+\\.)*)cap\\.link${HOST_END}`,
				"g",
			),
			replace: (_match, sub) => `${sub}${brand.shareDomain}`,
		},
		{
			name: "bundle-id",
			pattern: /(?<![A-Za-z0-9_.])so\.cap\.Cap(?![A-Za-z0-9_])/g,
			replace: () =>
				`${brand.desktop.bundleIdPrefix}.${brand.desktop.binaryName}`,
		},
		{
			name: "bundle-id",
			pattern: /(?<![A-Za-z0-9_.])so\.cap\.(?=[A-Za-z])/g,
			replace: () => `${brand.desktop.bundleIdPrefix}.`,
		},
		{
			name: "deep-link-scheme",
			pattern: /(?<![A-Za-z0-9_.-])cap-desktop(?![A-Za-z0-9_.-])/g,
			replace: () => brand.desktop.deepLinkScheme,
		},
		{
			name: "updater-endpoint",
			pattern:
				/(cdn\.crabnebula\.app\/(?:update|download)\/)cap\/cap(?![A-Za-z0-9_-])/g,
			replace: (_match, prefix) =>
				`${prefix}${brand.desktop.updater.crabnebulaApp}`,
		},
		{
			name: "source-repo",
			pattern:
				/(?<![A-Za-z0-9.-])github\.com\/CapSoftware\/Cap(?![A-Za-z0-9_.-])(?!\/(?:issues|pull|discussions)\/)/g,
			replace: () => brand.sourceRepo,
		},
		{
			name: "source-repo-api",
			pattern: /(?<=\/repos\/)CapSoftware\/Cap(?![A-Za-z0-9_.-])/g,
			replace: () => `${owner}/${repo}`,
		},
	);
	if (brand.desktop.updater.pubkey) {
		rules.push({
			name: "updater-pubkey",
			pattern: new RegExp(escapeRegExp(CAP_PUBKEY), "g"),
			replace: () => brand.desktop.updater.pubkey,
		});
	}
	return rules;
}

const RESIDUAL_TOKENS = [
	["domain", /(?<![A-Za-z0-9_-])cap\\{1,2}\.(?:so|link)(?![A-Za-z0-9_-])/g],
	[
		"domain",
		new RegExp(
			`${HOST_START}\\.?(?:[a-z0-9-]+\\.)*cap\\.(?:so|link)${HOST_END}`,
			"g",
		),
	],
	["bundle-id", /(?<![A-Za-z0-9_.])so\.cap\.(?=[A-Za-z])/g],
	["deep-link-scheme", /(?<![A-Za-z0-9_.-])cap-desktop(?![A-Za-z0-9_.-])/g],
	["updater-endpoint", /crabnebula\.app\/(?:update|download)\/cap\/cap/g],
	["updater-pubkey", new RegExp(escapeRegExp(CAP_PUBKEY), "g")],
	[
		"source-repo",
		/github\.com\/CapSoftware\/Cap(?![A-Za-z0-9_.-])(?!\/(?:issues|pull|discussions)\/)/g,
	],
];

const fitBox = (aspect, boxWidth, boxHeight) => {
	let w = boxWidth;
	let h = boxWidth / aspect;
	if (h > boxHeight) {
		h = boxHeight;
		w = boxHeight * aspect;
	}
	const round = (value) => Number(value.toFixed(3));
	return {
		x: round((boxWidth - w) / 2),
		y: round((boxHeight - h) / 2),
		w: round(w),
		h: round(h),
	};
};

const staticLogoSvg = (art, href, boxWidth) => {
	const { y, w, h } = fitBox(art.full.aspect, boxWidth, 40);
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${boxWidth}" height="40" viewBox="0 0 ${boxWidth} 40" fill="none"><image href="${href}" x="0" y="${y}" width="${w}" height="${h}"/></svg>`;
};

const adaptiveLogo = (art, boxWidth, fill, maskId) => {
	const { y, w, h } = fitBox(art.full.aspect, boxWidth, 40);
	const frame = `x="0" y="${y}" width="${w}" height="${h}"`;
	return `<image href="${art.full.color}" ${frame} /><mask id="${maskId}" maskUnits="userSpaceOnUse" ${frame}><image href="${art.full.text}" ${frame} /></mask><rect ${frame} fill="${fill}" mask="url(#${maskId})" />`;
};

const markImage = (art) => {
	const { x, y, w, h } = fitBox(art.mark.aspect, 40, 40);
	return `<image href="${art.mark.color}" x="${x}" y="${y}" width="${w}" height="${h}" />`;
};

const INLINE_FULL_LOGO =
	/(<svg\b[^>]*viewBox="0 0 103 40"[^>]*>)([\s\S]*?)(<\/svg>)/g;
const INLINE_MARK =
	/(<svg\b[^>]*viewBox="0 0 40 40"[^>]*>)([\s\S]*?)(<\/svg>)/g;

function replaceInlineLogos(file, text, art, counts) {
	if (!art || !ARTWORK_SIGNATURE.test(text)) return text;
	const slug = file.replace(/[^A-Za-z0-9]+/g, "-").slice(-40);
	let index = 0;
	const count = () => {
		counts.logo = (counts.logo ?? 0) + 1;
	};
	return text
		.replace(INLINE_FULL_LOGO, (match, open, inner, close) => {
			if (!ARTWORK_SIGNATURE.test(inner)) return match;
			const wordmark =
				/<path\b[^>]*?fill="([^"]+)"[^>]*?d="M58\.416 30\.448|<path\b[^>]*?d="M58\.416 30\.448[^>]*?fill="([^"]+)"/.exec(
					inner,
				);
			const fill = wordmark?.[1] ?? wordmark?.[2] ?? "currentColor";
			index += 1;
			count();
			return `${open}${adaptiveLogo(art, 103, fill, `brand-${slug}-${index}`)}${close}`;
		})
		.replace(INLINE_MARK, (match, open, inner, close) => {
			if (!ARTWORK_SIGNATURE.test(inner)) return match;
			count();
			return `${open}${markImage(art)}${close}`;
		});
}

const SECURITY_PAGE =
	"apps/web/app/(org)/dashboard/settings/organization/security/page.tsx";
const ADD_ONS_SUMMARY =
	"apps/web/app/(org)/dashboard/settings/organization/components/AddOnsSummary.tsx";
const DASHBOARD_NAV =
	"apps/web/app/(org)/dashboard/_components/Navbar/Items.tsx";
const OG_TEMPLATE = "apps/web/lib/og/template.tsx";
const SHARE_PAGE = "apps/web/app/s/[videoId]/page.tsx";
const SHARE_HEADER = "apps/web/app/s/[videoId]/_components/ShareHeader.tsx";
const TAILWIND_CONFIG = "packages/ui/style/tailwind.config.js";
const BRAND_COLOR_SETTING =
	"apps/web/app/(org)/dashboard/settings/organization/components/ShareableLinkBrandColor.tsx";
const COLOR_SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const COLOR_ROOT = ":root {\n\t--primary: #005cb1;\n";

function colorScaleCss(brand) {
	const variables = brand.colors.scale
		.map((value, index) => `\t--blue-${index + 1}: ${value};\n`)
		.join("");
	return `:root,\n.light,\n.light-theme {\n${variables}}\n\n${COLOR_ROOT}`;
}

const PATCHES = [
	{
		file: "scripts/bundle-gpui.mjs",
		find: '? "Cap.exe" : "Cap";',
		replace: (brand) =>
			`? "${brand.desktop.binaryName}.exe" : "${brand.desktop.binaryName}";`,
	},
	{
		file: "apps/desktop-gpui/meetings/src/dictionary.rs",
		find: 'Entry::new("Cap").with_sounds_like(&["Kap", "Capp", "Kapp"])',
		replace: () => 'Entry::new("Cap")',
	},
	{
		file: SECURITY_PAGE,
		find: /import \{ SignedBaaCard \} from "\.\.\/components\/SignedBaaCard";\n/,
		replace: () => "",
	},
	{
		file: SECURITY_PAGE,
		find: /[ \t]*<SignedBaaCard \/>\n/,
		replace: () => "",
	},
	{
		file: SECURITY_PAGE,
		find: /import \{ ComplianceCard \} from "\.\.\/components\/ComplianceCard";\n/,
		replace: () => "",
	},
	{
		file: SECURITY_PAGE,
		find: /[ \t]*<ComplianceCard \/>\n/,
		replace: () => "",
	},
	{
		file: SECURITY_PAGE,
		find: /[ \t]*<ComplianceCard \/>\n/,
		replace: () => "",
	},
	{
		file: "apps/web/components/UpgradeModal.tsx",
		find: /\t\{\n\t\ticon: <Shield className=\{iconStyling\} \/>,\n\t\ttitle: "Commercial license",[\s\S]*?\n\t\},\n/,
		replace: () => "",
	},
	{
		file: "apps/web/components/UpgradeModal.tsx",
		find: /\t\{\n\t\ticon: <ShieldCheck className=\{iconStyling\} \/>,\n\t\ttitle: "SOC 2, ISO 27001 & HIPAA",[\s\S]*?\n\t\},\n/,
		replace: () => "",
	},
	{
		file: ADD_ONS_SUMMARY,
		find: /\t\t\{\n\t\t\tanchor: "signed-baa",[\s\S]*?\n\t\t\},\n/,
		replace: () => "",
	},
	{
		file: DASHBOARD_NAV,
		find: 'import { MemberAvatars } from "./MemberAvatars";\n',
		replace: () =>
			'import { BrandAbout } from "./BrandAbout";\nimport { MemberAvatars } from "./MemberAvatars";\n',
	},
	{
		file: DASHBOARD_NAV,
		find: /<p className="px-3 mt-1 text-\[11px\] truncate text-gray-9">\s*Cap Software, Inc\. \{new Date\(\)\.getFullYear\(\)\}\s*<\/p>/,
		replace: () => "<BrandAbout />",
	},
	{
		file: SHARE_PAGE,
		find: 'import { PasswordGate } from "./_components/PasswordGate";\n',
		replace: () =>
			'import { BrandSourceNotice } from "./_components/BrandSourceNotice";\nimport { PasswordGate } from "./_components/PasswordGate";\n',
	},
	{
		file: SHARE_PAGE,
		find: "<AuthorizedContent video={data.video} searchParams={searchParams} />\n",
		replace: () =>
			"<AuthorizedContent video={data.video} searchParams={searchParams} />\n\t\t\t\t\t<BrandSourceNotice />\n",
	},
	{
		file: SHARE_HEADER,
		find: /(?:\/\*\*(?:(?!\*\/)[\s\S])*?\*\/\n)?const SIGNED_OUT_LINKS = \[[\s\S]*?\];\n\n?/,
		replace: () => "",
	},
	{
		file: SHARE_HEADER,
		find: /[ \t]*<div className="hidden items-center gap-5 md:flex">\s*\{SIGNED_OUT_LINKS\.map\([\s\S]*?\)\)\}\s*<\/div>\n/,
		replace: () => "",
	},
	{
		file: TAILWIND_CONFIG,
		colors: true,
		find: 'blue: getColorScale("blue"),',
		replace: (brand) =>
			`blue: { ...getColorScale("blue"), ${COLOR_SHADES.map((shade) => `${shade}: "${brand.colors.shades[shade]}"`).join(", ")} },`,
	},
	{
		file: BRAND_COLOR_SETTING,
		colors: true,
		find: 'const CAP_PLAY_BLUE = "#3B82F6";',
		replace: (brand) =>
			`const CAP_PLAY_BLUE = "${brand.colors.shades[500].toUpperCase()}";`,
	},
	{
		file: BRAND_COLOR_SETTING,
		colors: true,
		find: /Cap blue/g,
		replace: (brand) => `Cap ${brand.colors.name}`,
	},
	{
		file: "apps/web/app/globals.css",
		colors: true,
		find: COLOR_ROOT,
		replace: colorScaleCss,
	},
	{
		file: "apps/chrome-extension/src/popup/styles.css",
		colors: true,
		find: COLOR_ROOT,
		replace: colorScaleCss,
	},
	{
		file: "packages/ui/src/components/icons/Logo.tsx",
		artwork: true,
		find: /<GlassMark ids=\{ids\} \/>\s*\{!hideLogoName && <GlassWordmark ids=\{ids\} white=\{white\} \/>\}/,
		replace: () =>
			'{hideLogoName ? (<GlassMark ids={ids} />) : (<GlassWordmark ids={ids} white={white} width={Number(viewBoxDimensions.split(" ")[2]) || 120} />)}',
	},
	{
		file: OG_TEMPLATE,
		artwork: true,
		find: /\tCAP_ICON_DATA_URI,\n/,
		replace: () =>
			"\tCAP_FULL_LOGO_ASPECT,\n\tCAP_FULL_LOGO_DATA_URI,\n\tCAP_ICON_DATA_URI,\n",
	},
	{
		file: OG_TEMPLATE,
		artwork: true,
		find: /const logoMark = \(\) => \[\n[\s\S]*?\n\];\n/,
		replace: () => "",
	},
	{
		file: OG_TEMPLATE,
		artwork: true,
		find: /const WORDMARK_PATH =\n\t"[^"]*";\n/,
		replace: () => "",
	},
	{
		file: OG_TEMPLATE,
		artwork: true,
		find: /const CapFullLogo = \(\{ height, color \}[\s\S]*?\n\);\n/,
		replace: () =>
			'const CapFullLogo = ({ height }: { height: number; color: string }) => (\n\t<img\n\t\talt=""\n\t\tsrc={CAP_FULL_LOGO_DATA_URI}\n\t\twidth={Math.round(height * 0.62 * CAP_FULL_LOGO_ASPECT)}\n\t\theight={Math.round(height * 0.62)}\n\t/>\n);\n',
	},
	{
		file: "apps/desktop-gpui/src/assets.rs",
		artwork: true,
		find: /\("onboarding\/wordmark\.svg", br##"<svg[\s\S]*?<\/svg>"##\)/,
		replace: (brand) =>
			`("onboarding/wordmark.svg", br##"${staticLogoSvg(brand.artwork, brand.artwork.full.light, 120)}"##)`,
	},
];

function applyPatches(file, text, brand, counts) {
	let out = text;
	for (const patch of PATCHES) {
		if (patch.file !== file) continue;
		if (patch.artwork && !brand.artwork) continue;
		if (patch.colors && !brand.colors) continue;
		const found =
			typeof patch.find === "string"
				? out.includes(patch.find)
				: patch.find.test(out);
		if (!found) {
			throw new Error(
				`${file} changed upstream: the overlay no longer finds ${patch.find}`,
			);
		}
		const replacement = patch.replace(brand);
		out = out.replace(patch.find, () => replacement);
		counts.patch = (counts.patch ?? 0) + 1;
	}
	return out;
}

const PROTECTED_PHRASES = ["Based on Cap"];
const PROTECTED_FOLLOWERS = [
	" Software",
	"-Software",
	" Lock",
	"-Signature",
	"-Event-",
	"-iOS",
];
const SOURCE_FILE_EXTENSION =
	/^\.(?:tsx?|jsx?|mjs|cjs|rs|css|json|mdx?|toml|svg|png|jpe?g|webp|ico|icns|mp4|riv)\b/;
const MODULE_PATH = /^(?:@\/|@cap\/|\.{1,2}\/)/;
const HYPHEN_PREFIXES = ["app-gnome-"];
const WORD =
	/(?:(?<=%[0-9A-Fa-f]{2})|(?<![A-Za-z0-9_]))Cap(s?)(?![A-Za-z0-9])/g;
const ESCAPE_SPLIT =
	/(\\u\{[0-9a-fA-F]+\}|\\u[0-9a-fA-F]{4}|\\x[0-9a-fA-F]{2}|\\[nrtbfv0'"\\`$]|\\\r?\n)/;

function isProtected(whole, offset, length, phrases) {
	const before = whole.slice(0, offset);
	const after = whole.slice(offset + length);
	if (
		before.endsWith("-") &&
		!HYPHEN_PREFIXES.some((prefix) => before.endsWith(prefix))
	) {
		return true;
	}
	if (after.startsWith("_") && !/^_\d/.test(after)) return true;
	if (SOURCE_FILE_EXTENSION.test(after)) return true;
	if (PROTECTED_FOLLOWERS.some((follower) => after.startsWith(follower))) {
		return true;
	}
	return phrases.some((phrase) => {
		const at = phrase.indexOf("Cap");
		return (
			at >= 0 &&
			whole.slice(offset - at, offset - at + phrase.length) === phrase
		);
	});
}

function wordReplacer(brand, counts, notes, escape = (value) => value) {
	const phrases = [...PROTECTED_PHRASES, ...(brand.protectedPhrases ?? [])];
	return (segment) =>
		segment.replace(WORD, (match, plural, offset, whole) => {
			const after = whole.slice(offset + match.length);
			if (isProtected(whole, offset, match.length, phrases)) return match;
			counts.word = (counts.word ?? 0) + 1;
			if (notes) {
				notes.push(
					whole
						.slice(Math.max(0, offset - 30), offset + match.length + 30)
						.replace(/\s+/g, " "),
				);
			}
			const encoded = /%[0-9A-Fa-f]{2}$/.test(whole.slice(0, offset));
			const write = (value) =>
				encoded ? encodeURIComponent(value) : escape(value);
			if (plural) return write(brand.recordingNoun.plural);
			if (
				/^(?:-setup)?\.(?:exe|AppImage)\b/.test(after) ||
				/^ cap-(?:cli|muxer)\b/.test(after) ||
				/(?:^|[/\\])(?:bin|release|debug|MacOS)[/\\]$/.test(
					whole.slice(0, offset),
				)
			) {
				return brand.desktop.binaryName;
			}
			return write(brand.name);
		});
}

function replaceEscaped(content, replaceWords) {
	return content
		.split(ESCAPE_SPLIT)
		.map((part, index) => (index % 2 === 1 ? part : replaceWords(part)))
		.join("");
}

function spliceRanges(text, ranges, transform, transformRegex) {
	let out = "";
	let cursor = 0;
	for (const [start, end, raw] of ranges) {
		if (start < cursor) continue;
		out += text.slice(cursor, start);
		const body = text.slice(start, end);
		out +=
			raw === "regex"
				? transformRegex(body)
				: raw
					? transform(body)
					: replaceEscaped(body, transform);
		cursor = end;
	}
	return out + text.slice(cursor);
}

function rustStringRanges(text) {
	const ranges = [];
	const isIdent = (c) => /[A-Za-z0-9_]/.test(c ?? "");
	let i = 0;
	let rawPrefixEnd = -1;
	const n = text.length;
	while (i < n) {
		const c = text[i];
		const next = text[i + 1];
		if (c === "/" && next === "/") {
			const end = text.indexOf("\n", i);
			i = end === -1 ? n : end;
		} else if (c === "/" && next === "*") {
			let depth = 1;
			i += 2;
			while (i < n && depth > 0) {
				if (text[i] === "/" && text[i + 1] === "*") {
					depth += 1;
					i += 2;
				} else if (text[i] === "*" && text[i + 1] === "/") {
					depth -= 1;
					i += 2;
				} else {
					i += 1;
				}
			}
		} else if (c === '"') {
			let j = i + 1;
			while (j < n && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
			ranges.push([i + 1, Math.min(j, n), false]);
			i = j + 1;
		} else if (
			c === "r" &&
			(!isIdent(text[i - 1]) || i === rawPrefixEnd) &&
			/^r#*"/.test(text.slice(i, i + 40))
		) {
			let j = i + 1;
			while (text[j] === "#") j += 1;
			const close = `"${"#".repeat(j - i - 1)}`;
			const end = text.indexOf(close, j + 1);
			const stop = end === -1 ? n : end;
			ranges.push([j + 1, stop, true]);
			i = stop + close.length;
		} else if (
			(c === "b" || c === "c") &&
			!isIdent(text[i - 1]) &&
			(next === '"' ||
				(next === "r" && /^r#*"/.test(text.slice(i + 1, i + 41))))
		) {
			i += 1;
			rawPrefixEnd = i;
		} else if (c === "'") {
			if (next === "\\") {
				const end = text.indexOf("'", i + 3);
				i = end === -1 ? n : end + 1;
			} else {
				const width = text.codePointAt(i + 1) > 0xffff ? 2 : 1;
				i = text[i + 1 + width] === "'" ? i + width + 2 : i + 1;
			}
		} else if (isIdent(c)) {
			while (i < n && isIdent(text[i])) i += 1;
		} else {
			i += 1;
		}
	}
	return ranges;
}

function tomlStringRanges(text) {
	const ranges = [];
	let i = 0;
	const n = text.length;
	while (i < n) {
		const c = text[i];
		if (c === "#") {
			const end = text.indexOf("\n", i);
			i = end === -1 ? n : end;
		} else if (c === '"' || c === "'") {
			const triple = text.slice(i, i + 3) === c.repeat(3);
			const open = triple ? 3 : 1;
			const raw = c === "'";
			let j = i + open;
			if (triple) {
				while (j < n && text.slice(j, j + 3) !== c.repeat(3)) {
					j += !raw && text[j] === "\\" ? 2 : 1;
				}
			} else {
				while (j < n && text[j] !== c && text[j] !== "\n") {
					j += !raw && text[j] === "\\" ? 2 : 1;
				}
			}
			ranges.push([i + open, Math.min(j, n), raw]);
			i = j + open;
		} else {
			i += 1;
		}
	}
	return ranges;
}

function jsonValueRanges(text) {
	const ranges = [];
	let i = 0;
	const n = text.length;
	while (i < n) {
		if (text[i] !== '"') {
			i += 1;
			continue;
		}
		let j = i + 1;
		while (j < n && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
		let k = j + 1;
		while (k < n && /\s/.test(text[k])) k += 1;
		if (text[k] !== ":") ranges.push([i + 1, Math.min(j, n), false]);
		i = j + 1;
	}
	return ranges;
}

let typescript;
function loadTypeScript(root) {
	if (typescript !== undefined) return typescript;
	typescript = null;
	for (const base of [path.join(root, "package.json"), import.meta.url]) {
		try {
			typescript = createRequire(base)("typescript");
			break;
		} catch {
			typescript = null;
		}
	}
	return typescript;
}

function tsStringRanges(ts, file, text) {
	const ext = path.extname(file).toLowerCase();
	const scriptKind =
		ext === ".tsx"
			? ts.ScriptKind.TSX
			: ext === ".ts" || ext === ".mts" || ext === ".cts"
				? ts.ScriptKind.TS
				: ts.ScriptKind.JSX;
	const source = ts.createSourceFile(
		file,
		text,
		ts.ScriptTarget.Latest,
		true,
		scriptKind,
	);
	const ranges = [];
	const isModuleSpecifier = (node) => {
		const parent = node.parent;
		if (!parent) return false;
		if (
			(ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent)) &&
			parent.moduleSpecifier === node
		) {
			return true;
		}
		if (ts.isExternalModuleReference(parent)) return true;
		return (
			ts.isCallExpression(parent) &&
			parent.arguments[0] === node &&
			(parent.expression.kind === ts.SyntaxKind.ImportKeyword ||
				(ts.isIdentifier(parent.expression) &&
					parent.expression.text === "require"))
		);
	};
	const visit = (node) => {
		if (ts.isJsxText(node)) {
			ranges.push([node.pos, node.end, true]);
		} else if (ts.isStringLiteral(node)) {
			if (!isModuleSpecifier(node) && !MODULE_PATH.test(node.text)) {
				const jsxAttribute = node.parent && ts.isJsxAttribute(node.parent);
				ranges.push([node.getStart(source) + 1, node.end - 1, jsxAttribute]);
			}
		} else if (ts.isNoSubstitutionTemplateLiteral(node)) {
			ranges.push([node.getStart(source) + 1, node.end - 1, false]);
		} else if (
			node.kind === ts.SyntaxKind.TemplateHead ||
			node.kind === ts.SyntaxKind.TemplateMiddle
		) {
			ranges.push([node.getStart(source) + 1, node.end - 2, false]);
		} else if (node.kind === ts.SyntaxKind.RegularExpressionLiteral) {
			ranges.push([node.getStart(source), node.end, "regex"]);
		} else if (node.kind === ts.SyntaxKind.TemplateTail) {
			ranges.push([node.getStart(source) + 1, node.end - 1, false]);
		}
		ts.forEachChild(node, visit);
	};
	visit(source);
	return ranges.sort((a, b) => a[0] - b[0]);
}

function literalRanges(root, file, text) {
	const kind = kindOf(file);
	if (kind === "rust") return rustStringRanges(text);
	if (kind === "toml") return tomlStringRanges(text);
	if (kind === "json") return jsonValueRanges(text);
	if (kind === "prose") return [[0, text.length, true]];
	if (kind === "ts") {
		const ts = loadTypeScript(root);
		if (!ts) {
			throw new Error(
				"The typescript package is not installed. Run `bun install` first.",
			);
		}
		return tsStringRanges(ts, file, text);
	}
	return [];
}

export function isRewritable(file) {
	return kindOf(file) !== "binary";
}

function replaceColors(file, text, colors, counts) {
	const table = colors?.replace;
	if (!table || kindOf(file) === "rust") return text;
	const pattern = new RegExp(
		`#(?:${Object.keys(table)
			.map((value) => value.slice(1))
			.join("|")})(?![0-9a-fA-F])`,
		"gi",
	);
	return text.replace(pattern, (match) => {
		counts.color = (counts.color ?? 0) + 1;
		return table[match.toLowerCase()];
	});
}

export function transform(root, file, text, brand, notes) {
	const counts = {};
	let out = applyPatches(file, text, brand, counts);
	out = replaceInlineLogos(file, out, brand.artwork, counts);
	out = replaceColors(file, out, brand.colors, counts);
	for (const rule of tokenRules(brand)) {
		out = out.replace(rule.pattern, (...args) => {
			counts[rule.name] = (counts[rule.name] ?? 0) + 1;
			return rule.replace(...args);
		});
	}
	const ranges = literalRanges(root, file, out);
	if (ranges.length) {
		out = spliceRanges(
			out,
			ranges,
			wordReplacer(brand, counts, notes),
			wordReplacer(brand, counts, notes, escapeRegExp),
		);
	}
	if (file === "apps/desktop-gpui/tauri.conf.json") {
		out = out.replace(
			/("mainBinaryName":\s*")[^"]*(")/,
			(_match, open, close) => `${open}${brand.desktop.binaryName}${close}`,
		);
	}
	return { text: out, counts };
}

export function residuals(root, file, text, phrases = []) {
	const found = [];
	const lineOf = (index) => text.slice(0, index).split("\n").length;
	const context = (index, length) =>
		text
			.slice(Math.max(0, index - 40), index + length + 40)
			.replace(/\s+/g, " ")
			.trim();
	for (const [name, pattern] of RESIDUAL_TOKENS) {
		for (const match of text.matchAll(pattern)) {
			found.push({
				type: name,
				line: lineOf(match.index),
				text: context(match.index, match[0].length),
			});
		}
	}
	for (const [start, end] of literalRanges(root, file, text)) {
		const body = text.slice(start, end);
		for (const match of body.matchAll(
			/(?:(?<=%[0-9A-Fa-f]{2})|(?<![A-Za-z0-9_]))Caps?(?![A-Za-z0-9])/g,
		)) {
			const after = body.slice(match.index + match[0].length);
			if (after.startsWith(" Lock")) continue;
			const index = start + match.index;
			const type = /^[ -]Software/.test(after)
				? "legal-entity"
				: isProtected(body, match.index, match[0].length, [
							...PROTECTED_PHRASES,
							...phrases,
						])
					? "protocol"
					: "word";
			found.push({
				type,
				line: lineOf(index),
				text: context(index, match[0].length),
			});
		}
	}
	return found;
}

export function copyOverrides(configRoot, root, brand, dryRun) {
	const base = path.join(configRoot, "brand", "overrides");
	const copied = [];
	if (!fs.existsSync(base)) return copied;
	const walk = (dir) => {
		for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
			const full = path.join(dir, entry.name);
			if (entry.isDirectory()) {
				walk(full);
			} else if (entry.name !== ".gitkeep") {
				const relative = path.relative(base, full);
				copied.push(relative.split(path.sep).join("/"));
				if (dryRun) continue;
				const target = path.join(root, relative);
				fs.mkdirSync(path.dirname(target), { recursive: true });
				const buffer = fs.readFileSync(full);
				if (buffer.subarray(0, 8192).includes(0)) {
					fs.writeFileSync(target, buffer);
				} else {
					fs.writeFileSync(
						target,
						buffer
							.toString("utf8")
							.replaceAll("{{brand.name}}", brand.name)
							.replaceAll("{{brand.domain}}", brand.domain)
							.replaceAll("__BRAND_NAME__", brand.name)
							.replaceAll("__BRAND_LEGAL_NAME__", brand.legalName)
							.replaceAll("__BRAND_SOURCE_REPO__", brand.sourceRepo),
					);
				}
			}
		}
	};
	walk(base);
	return copied;
}

export function overridePaths(configRoot) {
	return new Set(copyOverrides(configRoot, configRoot, {}, true));
}
