#!/usr/bin/env bash
set -euo pipefail

# Brings in what Cap changed since the last update as one change, without
# Cap's commit history. brand/upstream-base records the Cap commit this
# repository is based on.
#
# Usage: scripts/brand/update.sh [<cap-commit-or-ref>]   (default: upstream/main)

cd "$(git rev-parse --show-toplevel)"

if [[ -n "$(git status --porcelain)" ]]; then
	echo "error: commit or discard your changes first" >&2
	exit 1
fi

base="$(cat brand/upstream-base)"
if [[ $# -gt 0 ]]; then
	target="$(git rev-parse --verify "$1^{commit}")"
else
	git fetch upstream
	target="$(git rev-parse --verify "upstream/main^{commit}")"
fi
git cat-file -e "$base^{commit}" 2>/dev/null || git fetch upstream "$base"

if [[ "$base" == "$target" ]]; then
	echo "Already at Cap ${base:0:12}."
	exit 0
fi

# This history does not descend from Cap's, so Git has no common ancestor to
# merge from. Name one for the length of the merge; the note is local and is
# removed again below.
head="$(git rev-parse HEAD)"
parents="$(git rev-list --parents -n 1 "$head" | cut -s -d' ' -f2-)"
# shellcheck disable=SC2086
git replace --graft "$head" $parents "$base"
trap 'git replace -d "$head" > /dev/null' EXIT

merged=0
git merge --squash "$target" || merged=$?

printf '%s\n' "$target" > brand/upstream-base
git add brand/upstream-base

if [[ "$merged" != 0 ]]; then
	echo "Cap ${target:0:12} conflicts with local changes. Resolve the files listed above, git add them, then commit." >&2
	exit "$merged"
fi
echo "Staged Cap ${base:0:12}..${target:0:12}. Review, then: git commit -m \"Update to Cap ${target:0:12}\""
