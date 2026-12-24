const LEGAL_NAME = "__BRAND_LEGAL_NAME__";
const SOURCE_URL = "https://__BRAND_SOURCE_REPO__";

export function BrandSourceNotice() {
	return (
		<div className="shrink-0 border-t border-gray-4 bg-gray-2 px-4 py-1.5 text-center text-[11px] leading-4 text-gray-9 lg:px-8 lg:text-left">
			{LEGAL_NAME} {new Date().getFullYear()}
			<span aria-hidden="true"> · </span>
			<a
				className="underline underline-offset-2 transition-colors hover:text-gray-12"
				href={SOURCE_URL}
				target="_blank"
				rel="noreferrer"
			>
				Source code
			</a>
		</div>
	);
}
