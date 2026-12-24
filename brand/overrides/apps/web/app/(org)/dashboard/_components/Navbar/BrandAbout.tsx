"use client";

import {
	Button,
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@cap/ui";
import { faCircleInfo } from "@fortawesome/free-solid-svg-icons/faCircleInfo";
import { useState } from "react";
import { FontAwesomeIcon } from "@/components/FontAwesomeIcon";

const BRAND_NAME = "__BRAND_NAME__";
const LEGAL_NAME = "__BRAND_LEGAL_NAME__";
const SOURCE_URL = "https://__BRAND_SOURCE_REPO__";
const LICENSE_URL = "https://www.gnu.org/licenses/agpl-3.0.html";

const linkStyle = "font-medium underline underline-offset-2 text-gray-12";

export function BrandAbout() {
	const [open, setOpen] = useState(false);

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<p className="px-3 mt-1 text-[11px] leading-4 text-gray-9">
				{LEGAL_NAME} {new Date().getFullYear()}
				<span aria-hidden="true"> · </span>
				<DialogTrigger asChild>
					<button
						type="button"
						className="underline underline-offset-2 transition-colors hover:text-gray-12"
					>
						About
					</button>
				</DialogTrigger>
			</p>
			<DialogContent className="p-0 w-full max-w-md rounded-xl bg-gray-2">
				<DialogHeader
					icon={<FontAwesomeIcon icon={faCircleInfo} />}
					description="Licence and source code"
				>
					<DialogTitle className="text-lg text-gray-12">
						About {BRAND_NAME}
					</DialogTitle>
				</DialogHeader>
				<div className="flex flex-col gap-3 p-5 text-sm leading-6 text-gray-11">
					<p>
						{BRAND_NAME} is operated by {LEGAL_NAME}.
					</p>
					<p>
						Based on Cap, &copy; 2023-present Cap Software, Inc. This is a
						modified version, released under the GNU Affero General Public
						License, version 3.
					</p>
					<p>
						<a
							className={linkStyle}
							href={SOURCE_URL}
							target="_blank"
							rel="noreferrer"
						>
							Source code
						</a>
						<span aria-hidden="true"> · </span>
						<a
							className={linkStyle}
							href={LICENSE_URL}
							target="_blank"
							rel="noreferrer"
						>
							Licence
						</a>
					</p>
				</div>
				<DialogFooter>
					<Button variant="gray" size="sm" onClick={() => setOpen(false)}>
						Close
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
