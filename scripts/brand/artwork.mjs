#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const sharp = createRequire(path.join(root, "package.json"))("sharp");

const source = path.join(root, "brand", "logo", "source.png");
const overrides = path.join(root, "brand", "overrides");
const brand = JSON.parse(
	fs.readFileSync(path.join(root, "brand", "brand.json"), "utf8"),
);

const WHITE_FLOOR = 10;
const WHITE_CEILING = 56;

const { data: pixels, info } = await sharp(source)
	.ensureAlpha()
	.raw()
	.toBuffer({ resolveWithObject: true });
const { width, height } = info;

const distance = new Uint8Array(width * height);
for (let i = 0; i < width * height; i += 1) {
	const p = i * 4;
	const opacity = pixels[p + 3] / 255;
	const channel = (offset) => 255 - (255 - pixels[p + offset]) * opacity;
	distance[i] = 255 - Math.min(channel(0), channel(1), channel(2));
}

const columnInk = new Uint32Array(width);
for (let x = 0; x < width; x += 1) {
	for (let y = 0; y < height; y += 1) {
		if (distance[y * width + x] > WHITE_CEILING) columnInk[x] += 1;
	}
}
let firstInk = 0;
while (firstInk < width && columnInk[firstInk] === 0) firstInk += 1;
let split = firstInk;
while (split < width && columnInk[split] > 0) split += 1;
let wordStart = split;
while (wordStart < width && columnInk[wordStart] === 0) wordStart += 1;
split = Math.floor((split + wordStart) / 2);
if (firstInk >= width || wordStart >= width) {
	throw new Error(
		"brand/logo/source.png needs a mark on the left and a wordmark on the right, on a white background",
	);
}

const outside = new Uint8Array(width * height);
const queue = [];
const visit = (x, y) => {
	if (x < 0 || y < 0 || x >= split || y >= height) return;
	const i = y * width + x;
	if (outside[i] || distance[i] > WHITE_CEILING) return;
	outside[i] = 1;
	queue.push(i);
};
for (let x = 0; x < split; x += 1) {
	visit(x, 0);
	visit(x, height - 1);
}
for (let y = 0; y < height; y += 1) {
	visit(0, y);
	visit(split - 1, y);
}
while (queue.length) {
	const i = queue.pop();
	const x = i % width;
	const y = (i - x) / width;
	visit(x + 1, y);
	visit(x - 1, y);
	visit(x, y + 1);
	visit(x, y - 1);
}

const rgba = Buffer.alloc(width * height * 4);
const kind = new Uint8Array(width * height);
const MARK = 1;
const TEXT = 2;
const ACCENT = 3;
for (let y = 0; y < height; y += 1) {
	for (let x = 0; x < width; x += 1) {
		const i = y * width + x;
		const p = i * 4;
		const inMark = x < split;
		const keyed = inMark ? outside[i] === 1 : true;
		let alpha = 1;
		if (keyed) {
			alpha = Math.min(
				1,
				Math.max(
					0,
					(distance[i] - WHITE_FLOOR) / (WHITE_CEILING - WHITE_FLOOR),
				),
			);
		}
		if (alpha === 0) continue;
		const channel = (offset) => {
			const value = pixels[p + offset];
			return Math.max(
				0,
				Math.min(255, Math.round((value - 255 * (1 - alpha)) / alpha)),
			);
		};
		const r = channel(0);
		const g = channel(1);
		const b = channel(2);
		rgba[p] = r;
		rgba[p + 1] = g;
		rgba[p + 2] = b;
		rgba[p + 3] = Math.round(alpha * 255);
		kind[i] = inMark ? MARK : r - b > 80 && r > 140 ? ACCENT : TEXT;
	}
}

const bounds = (matches) => {
	let left = width;
	let top = height;
	let right = -1;
	let bottom = -1;
	for (let y = 0; y < height; y += 1) {
		for (let x = 0; x < width; x += 1) {
			const i = y * width + x;
			if (rgba[i * 4 + 3] > 24 && matches(kind[i])) {
				if (x < left) left = x;
				if (x > right) right = x;
				if (y < top) top = y;
				if (y > bottom) bottom = y;
			}
		}
	}
	return { left, top, width: right - left + 1, height: bottom - top + 1 };
};

const layer = (box, paint) => {
	const out = Buffer.alloc(box.width * box.height * 4);
	for (let y = 0; y < box.height; y += 1) {
		for (let x = 0; x < box.width; x += 1) {
			const i = (y + box.top) * width + (x + box.left);
			const color = paint(kind[i], i);
			if (!color) continue;
			const o = (y * box.width + x) * 4;
			out[o] = color[0];
			out[o + 1] = color[1];
			out[o + 2] = color[2];
			out[o + 3] = color[3];
		}
	}
	return sharp(out, {
		raw: { width: box.width, height: box.height, channels: 4 },
	});
};

const original = (_kind, i) => [
	rgba[i * 4],
	rgba[i * 4 + 1],
	rgba[i * 4 + 2],
	rgba[i * 4 + 3],
];
const fullBox = bounds((value) => value !== 0);
const markBox = bounds((value) => value === MARK);

const full = {
	light: layer(fullBox, original),
	dark: layer(fullBox, (value, i) =>
		value === TEXT ? [255, 255, 255, rgba[i * 4 + 3]] : original(value, i),
	),
	color: layer(fullBox, (value, i) =>
		value === TEXT || value === 0 ? null : original(value, i),
	),
	text: layer(fullBox, (value, i) =>
		value === TEXT ? [255, 255, 255, rgba[i * 4 + 3]] : null,
	),
};
const mark = layer(markBox, (value, i) =>
	value === MARK ? original(value, i) : null,
);
const silhouette = layer(markBox, (value, i) => {
	if (value !== MARK) return null;
	const p = i * 4;
	const whiteness = Math.min(rgba[p], rgba[p + 1], rgba[p + 2]);
	const cutOut = Math.max(0, Math.min(1, (whiteness - 200) / 40));
	return [0, 0, 0, Math.round(rgba[p + 3] * (1 - cutOut))];
});

const png = (image, options = {}) =>
	image
		.clone()
		.png({ compressionLevel: 9, ...options })
		.toBuffer();
const fit = async (image, boxWidth, boxHeight) =>
	sharp(await png(image))
		.resize(boxWidth, boxHeight, {
			fit: "inside",
			kernel: "lanczos3",
		})
		.png()
		.toBuffer();
const canvas = (size, background = { r: 0, g: 0, b: 0, alpha: 0 }) =>
	sharp({
		create: {
			width: size[0],
			height: size[1],
			channels: 4,
			background,
		},
	});
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };

const centered = async (image, size, scale, background) => {
	const [w, h] = Array.isArray(size) ? size : [size, size];
	const inner = await fit(
		image,
		Math.max(1, Math.round(w * scale)),
		Math.max(1, Math.round(h * scale)),
	);
	return canvas([w, h], background)
		.composite([{ input: inner, gravity: "center" }])
		.png({ compressionLevel: 9 })
		.toBuffer();
};

const appIcon = async (size) => {
	const plate = Math.round(size * 0.805);
	const radius = Math.round(plate * 0.225);
	const offset = Math.round((size - plate) / 2);
	const plateSvg = Buffer.from(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect x="${offset}" y="${offset}" width="${plate}" height="${plate}" rx="${radius}" fill="#fff"/><rect x="${offset + 0.5}" y="${offset + 0.5}" width="${plate - 1}" height="${plate - 1}" rx="${radius}" fill="none" stroke="#000" stroke-opacity="0.08"/></svg>`,
	);
	const inner = await fit(
		mark,
		Math.max(1, Math.round(plate * 0.66)),
		Math.max(1, Math.round(plate * 0.66)),
	);
	return canvas([size, size])
		.composite([{ input: plateSvg }, { input: inner, gravity: "center" }])
		.png({ compressionLevel: 9 })
		.toBuffer();
};

const ico = (images) => {
	const header = Buffer.alloc(6 + images.length * 16);
	header.writeUInt16LE(1, 2);
	header.writeUInt16LE(images.length, 4);
	let offset = header.length;
	images.forEach(({ size, data }, index) => {
		const entry = 6 + index * 16;
		header.writeUInt8(size >= 256 ? 0 : size, entry);
		header.writeUInt8(size >= 256 ? 0 : size, entry + 1);
		header.writeUInt16LE(1, entry + 4);
		header.writeUInt16LE(32, entry + 6);
		header.writeUInt32LE(data.length, entry + 8);
		header.writeUInt32LE(offset, entry + 12);
		offset += data.length;
	});
	return Buffer.concat([header, ...images.map((image) => image.data)]);
};

const written = [];
const write = (relative, contents) => {
	const target = path.join(overrides, relative);
	fs.mkdirSync(path.dirname(target), { recursive: true });
	fs.writeFileSync(target, contents);
	written.push(relative);
};

const dataUri = (buffer) =>
	`data:image/png;base64,${buffer.toString("base64")}`;
const embedded = async (image, boxWidth, boxHeight) =>
	dataUri(
		await sharp(await fit(image, boxWidth, boxHeight))
			.png({ compressionLevel: 9, palette: true, colors: 256, effort: 10 })
			.toBuffer(),
	);

const fullAspect = fullBox.width / fullBox.height;
const markAspect = markBox.width / markBox.height;
const art = {
	full: {
		aspect: Number(fullAspect.toFixed(4)),
		light: await embedded(full.light, 480, 480),
		dark: await embedded(full.dark, 480, 480),
		color: await embedded(full.color, 480, 480),
		text: await embedded(full.text, 480, 480),
	},
	mark: {
		aspect: Number(markAspect.toFixed(4)),
		color: await embedded(mark, 200, 200),
	},
};
fs.writeFileSync(
	path.join(root, "brand", "artwork.json"),
	`${JSON.stringify(art, null, "\t")}\n`,
);

const box = (aspect, boxWidth, boxHeight) => {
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
const fullSvg = (href, boxWidth) => {
	const { y, w, h } = box(fullAspect, boxWidth, 40);
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${boxWidth}" height="40" viewBox="0 0 ${boxWidth} 40" fill="none"><image href="${href}" x="0" y="${y}" width="${w}" height="${h}"/></svg>\n`;
};
const markPlacement = box(markAspect, 40, 40);
const markSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40" fill="none"><image href="${art.mark.color}" x="${markPlacement.x}" y="${markPlacement.y}" width="${markPlacement.w}" height="${markPlacement.h}"/></svg>\n`;

for (const size of [16, 32]) {
	write(
		`apps/web/public/favicon-${size}x${size}.png`,
		await centered(mark, size, 1),
	);
}
write(
	"apps/web/public/favicon.ico",
	ico(
		await Promise.all(
			[16, 32, 48].map(async (size) => ({
				size,
				data: await centered(mark, size, 1),
			})),
		),
	),
);
write(
	"apps/web/public/android-chrome-192x192.png",
	await centered(mark, 192, 0.72, WHITE),
);
write(
	"apps/web/public/android-chrome-512x512.png",
	await centered(mark, 512, 0.72, WHITE),
);
write(
	"apps/web/public/apple-touch-icon.png",
	await centered(mark, 180, 0.7, WHITE),
);
write("apps/web/public/mstile-150x150.png", await centered(mark, 270, 0.6));
write(
	"apps/web/public/og.png",
	await centered(full.light, [1246, 654], 0.6, WHITE),
);
write(
	"apps/web/public/cap-logo.png",
	await centered(full.light, [1440, 480], 0.82),
);
write("apps/web/public/cap-icon.svg", markSvg);
write(
	"apps/web/public/safari-pinned-tab.svg",
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M4.2 2.1c0-1 1.1-1.7 2-1.2l8.5 4.9c.9.5.9 1.9 0 2.4L6.2 13.1c-.9.5-2-.2-2-1.2V2.1z"/></svg>\n',
);

for (const size of [16, 32, 48, 128, 256]) {
	write(
		`apps/chrome-extension/public/icons/icon-${size}.png`,
		await centered(mark, size, 1),
	);
}

const desktopIcons = {
	"32x32.png": 32,
	"128x128.png": 128,
	"128x128@2x.png": 256,
	"icon.png": 512,
	"Square310x310Logo.png": 310,
};
for (const [name, size] of Object.entries(desktopIcons)) {
	write(`apps/desktop-gpui/icons/${name}`, await appIcon(size));
}
write("apps/desktop-gpui/assets/dock-icon.png", await appIcon(512));
write(
	"apps/desktop-gpui/icons/icon.ico",
	ico(
		await Promise.all(
			[16, 24, 32, 48, 64, 256].map(async (size) => ({
				size,
				data: await appIcon(size),
			})),
		),
	),
);
if (process.platform === "darwin") {
	const iconset = fs.mkdtempSync(path.join(os.tmpdir(), "brand-icon-"));
	const folder = path.join(iconset, "icon.iconset");
	fs.mkdirSync(folder);
	for (const size of [16, 32, 128, 256, 512]) {
		fs.writeFileSync(
			path.join(folder, `icon_${size}x${size}.png`),
			await appIcon(size),
		);
		fs.writeFileSync(
			path.join(folder, `icon_${size}x${size}@2x.png`),
			await appIcon(size * 2),
		);
	}
	const icns = path.join(iconset, "icon.icns");
	execFileSync("iconutil", ["-c", "icns", "-o", icns, folder]);
	write("apps/desktop-gpui/icons/macos/icon.icns", fs.readFileSync(icns));
	fs.rmSync(iconset, { recursive: true, force: true });
}
write(
	"apps/desktop-gpui/assets/tray/tray-default-icon.png",
	await centered(silhouette, 424, 0.72),
);
write(
	"apps/desktop-gpui/assets/icons/logo-full.svg",
	fullSvg(art.full.light, 103),
);
write(
	"apps/desktop-gpui/assets/icons/logo-full-dark.svg",
	fullSvg(art.full.dark, 103),
);
write("apps/desktop-gpui/assets/icons/logo-mark.svg", markSvg);
write("crates/rendering/assets/watermark.svg", fullSvg(art.full.light, 103));

const literal = (value) => JSON.stringify(value);

write(
	"packages/ui/src/components/icons/glass-logo.tsx",
	`import { useId } from "react";

const MARK = ${literal(art.mark.color)};
const FULL_COLOR = ${literal(art.full.color)};
const FULL_TEXT = ${literal(art.full.text)};
const FULL_ASPECT = ${art.full.aspect};
const MARK_BOX = ${literal(markPlacement)};

export const WORDMARK_PATH = "";

export type GlassLogoIds = {
	id: (name: string) => string;
	url: (name: string) => string;
};

export const useGlassLogoIds = (): GlassLogoIds => {
	const prefix = \`brand-logo-\${useId().replace(/[^a-zA-Z0-9_-]/g, "")}\`;
	return {
		id: (name) => \`\${prefix}-\${name}\`,
		url: (name) => \`url(#\${prefix}-\${name})\`,
	};
};

export const GlassMark = (_props: { ids: GlassLogoIds }) => (
	<image
		href={MARK}
		x={MARK_BOX.x}
		y={MARK_BOX.y}
		width={MARK_BOX.w}
		height={MARK_BOX.h}
	/>
);

export const GlassWordmark = ({
	ids: { id, url },
	white,
	width = 120,
}: {
	ids: GlassLogoIds;
	white?: boolean;
	width?: number;
}) => {
	const logoWidth = Math.min(width, 40 * FULL_ASPECT);
	const logoHeight = logoWidth / FULL_ASPECT;
	const y = (40 - logoHeight) / 2;
	const frame = { x: 0, y, width: logoWidth, height: logoHeight };

	return (
		<g>
			<image href={FULL_COLOR} {...frame} />
			<mask id={id("text")} maskUnits="userSpaceOnUse" {...frame}>
				<image href={FULL_TEXT} {...frame} />
			</mask>
			<rect
				{...frame}
				className={white ? undefined : "fill-gray-12"}
				fill="#F5F7FA"
				mask={url("text")}
			/>
		</g>
	);
};
`,
);

write(
	"packages/ui/src/components/LogoSpinner.tsx",
	`const MARK = ${literal(art.mark.color)};
const MARK_BOX = ${literal(box(markAspect, 28, 28))};

export const LogoSpinner = ({ className }: { className: string }) => {
	return (
		<svg
			className={className}
			xmlns="http://www.w3.org/2000/svg"
			fill="none"
			viewBox="0 0 40 40"
		>
			<title>${brand.name}</title>
			<rect width="39.5" height="39.5" x="0.25" y="0.25" fill="#fff" rx="7.75" />
			<rect
				width="39.5"
				height="39.5"
				x="0.25"
				y="0.25"
				stroke="#E7EAF0"
				strokeWidth="0.5"
				rx="7.75"
			/>
			<image
				href={MARK}
				x={6 + MARK_BOX.x}
				y={6 + MARK_BOX.y}
				width={MARK_BOX.w}
				height={MARK_BOX.h}
			/>
		</svg>
	);
};
`,
);

const wordBox = bounds((value) => value === TEXT || value === ACCENT);
const wordmark = layer(wordBox, (value, i) =>
	value === TEXT || value === ACCENT ? original(value, i) : null,
);
const wordCanvasHeight = Math.round(wordBox.height / 0.56);
const wordCanvas = await canvas([wordBox.width, wordCanvasHeight])
	.composite([{ input: await png(wordmark), gravity: "center" }])
	.png()
	.toBuffer();
const iconSquare = await appIcon(160);

write(
	"apps/web/lib/og/cap-logo.ts",
	`export const CAP_ICON_DATA_URI = ${literal(dataUri(iconSquare))};
export const CAP_WORDMARK_DATA_URI = ${literal(
		dataUri(
			await sharp(wordCanvas)
				.resize({ height: 160 })
				.png({ compressionLevel: 9, palette: true })
				.toBuffer(),
		),
	)};
export const CAP_FULL_LOGO_DATA_URI = ${literal(art.full.light)};

export const CAP_WORDMARK_ASPECT = ${(wordBox.width / wordCanvasHeight).toFixed(4)};
export const CAP_WORDMARK_GAP = 0.12;
export const CAP_FULL_LOGO_ASPECT = ${art.full.aspect};
`,
);

const preview = path.join(root, "brand", "logo", "preview.png");
const tile = async (image, background) =>
	centered(image, [600, 180], 0.86, background);
fs.writeFileSync(
	preview,
	await canvas([1240, 620], { r: 235, g: 237, b: 242, alpha: 1 })
		.composite([
			{ input: await tile(full.light, WHITE), left: 20, top: 20 },
			{
				input: await tile(full.dark, { r: 17, g: 17, b: 19, alpha: 1 }),
				left: 620,
				top: 20,
			},
			{ input: await appIcon(256), left: 20, top: 220 },
			{
				input: await centered(mark, 128, 1, {
					r: 17,
					g: 17,
					b: 19,
					alpha: 1,
				}),
				left: 300,
				top: 220,
			},
			{ input: await centered(mark, 32, 1, WHITE), left: 300, top: 370 },
			{ input: await centered(mark, 16, 1, WHITE), left: 350, top: 370 },
			{
				input: await centered(silhouette, 128, 0.8, WHITE),
				left: 450,
				top: 220,
			},
			{
				input: await centered(full.color, [600, 180], 0.86, WHITE),
				left: 620,
				top: 220,
			},
			{
				input: await centered(full.text, [600, 180], 0.86, {
					r: 60,
					g: 60,
					b: 200,
					alpha: 1,
				}),
				left: 620,
				top: 420,
			},
		])
		.png()
		.toBuffer(),
);

console.log(
	`Logo ${fullBox.width}x${fullBox.height}, mark ${markBox.width}x${markBox.height}.`,
);
console.log(`Wrote ${written.length} files to brand/overrides.`);
console.log(`Preview: ${preview}`);
