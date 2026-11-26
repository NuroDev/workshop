#!/usr/bin/env bash
# Applies each historic-bug patch in mutants/, runs the replay model, and
# requires it to fail. Restores the source after every patch.
set -euo pipefail

skill_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(git -C "$skill_dir" rev-parse --show-toplevel)"
cd "$repo_root"

if ! git diff --quiet -- workers/valor/src; then
	echo "workers/valor/src has uncommitted changes; commit or set them aside first." >&2
	exit 2
fi

survivors=()
for patch in "$skill_dir"/mutants/*.patch; do
	name="$(basename "$patch" .patch)"
	if ! git apply "$patch" 2>/dev/null; then
		survivors+=("$name")
		echo "STALE     $name (patch no longer applies; recreate it against the current code)"
		continue
	fi
	if pnpm --filter @workers/valor exec vp test run __tests__/replay >"/tmp/valor-mutant-$name.log" 2>&1; then
		survivors+=("$name")
		echo "SURVIVED  $name (log: /tmp/valor-mutant-$name.log)"
	else
		echo "caught    $name"
	fi
	git checkout -- workers/valor/src
done

if ((${#survivors[@]} > 0)); then
	echo "The model missed ${#survivors[@]} historic bug(s): ${survivors[*]}" >&2
	exit 1
fi
