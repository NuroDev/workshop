#!/usr/bin/env bash
# Runs the replay model on the unmodified source, then applies each historic-bug
# patch in mutants/ and requires the model to fail on a broken promise. Restores
# the source after every patch and on exit.
set -euo pipefail

skill_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(git -C "$skill_dir" rev-parse --show-toplevel)"
cd "$repo_root"

if ! git diff --quiet -- workers/valor/src; then
	echo "workers/valor/src has uncommitted changes; commit or set them aside first." >&2
	exit 2
fi

tmp_root="${TMPDIR:-/tmp}"
log_dir="$(mktemp -d "${tmp_root%/}/valor-mutants.XXXXXX")"
trap 'git checkout -- workers/valor/src' EXIT

run_model() {
	pnpm --filter @workers/valor exec vp test run __tests__/replay >"$1" 2>&1
}

if ! run_model "$log_dir/baseline.log"; then
	echo "The model fails on the unmodified source (log: $log_dir/baseline.log)." >&2
	exit 1
fi
echo "baseline  passes"

survivors=()
for patch in "$skill_dir"/mutants/*.patch; do
	name="$(basename "$patch" .patch)"
	log="$log_dir/$name.log"
	if ! git apply "$patch" 2>/dev/null; then
		survivors+=("$name")
		echo "STALE     $name (patch no longer applies; recreate it against the current code)"
		continue
	fi
	if run_model "$log"; then
		survivors+=("$name")
		echo "SURVIVED  $name (log: $log)"
	elif grep -qE 'AssertionError|ReplayViolation' "$log"; then
		echo "caught    $name"
	else
		survivors+=("$name")
		echo "ERRORED   $name: failed without a broken promise (log: $log)"
	fi
	git checkout -- workers/valor/src
done

if ((${#survivors[@]} > 0)); then
	echo "The model missed ${#survivors[@]} historic bug(s): ${survivors[*]}" >&2
	exit 1
fi
echo "Logs: $log_dir"
