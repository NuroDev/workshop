import { Result } from 'better-result';

import { digestSpk, toHex } from '#/lib/spk/digest.ts';
import type { SpkDigest } from '#/lib/spk/digest.ts';
import { concatBytes, tarEnd, tarEntry, tarHeader, tarPadding } from '#/lib/spk/tar.ts';

/**
 * Builds `.spk` files for packages that publish none: every entry a package
 * defines, then its `package.tgz` streamed straight from upstream.
 */

const ENCODER = new TextEncoder();

/** One file in an SPK beside `package.tgz`, such as `INFO` or `scripts/postinst`. */
export interface SpkFile {
	content: string | Uint8Array;
	/** Its path in the archive. Files under `scripts/` are made executable. */
	name: string;
}

/**
 * An SPK laid out around a `package.tgz` that streams in later: `head` is
 * every other entry plus that entry's header, and `tail` is its padding and
 * the end of the archive.
 */
export interface SpkLayout {
	head: Uint8Array;
	size: number;
	tail: Uint8Array;
}

/** Formats `INFO`'s `key="value"` lines, in the order given. */
export function formatInfo(fields: Record<string, string>): string {
	return Object.entries(fields)
		.map(([key, value]) => `${key}="${value}"\n`)
		.join('');
}

/** Formats a time as `INFO`'s `create_time`, such as `20261203-16:50:04`. */
export function formatCreateTime(date: Date): string {
	const iso = date.toISOString();
	return `${iso.slice(0, 10).replaceAll('-', '')}-${iso.slice(11, 19)}`;
}

/**
 * Lays out an SPK: `files` in order, each directory entry before the first
 * file in it, then a `package.tgz` of `packageSize` bytes. Every entry
 * carries `mtime`, so the same inputs always yield the same bytes and an
 * `md5` computed once stays true for every later download.
 */
export function layoutSpk(options: {
	files: Array<SpkFile>;
	mtime: number;
	packageSize: number;
}): SpkLayout {
	const { mtime, packageSize } = options;
	const directories = new Set<string>();

	const entries = options.files.flatMap(({ content, name }) => {
		const slash = name.lastIndexOf('/');
		const directory = slash === -1 ? undefined : name.slice(0, slash + 1);
		const headers: Array<Uint8Array> = [];
		if (directory && !directories.has(directory)) {
			directories.add(directory);
			headers.push(
				tarHeader({
					mode: 0o755,
					mtime,
					name: directory,
					size: 0,
					type: 'directory',
				}),
			);
		}

		const mode = name.startsWith('scripts/') ? 0o755 : 0o644;
		const data = typeof content === 'string' ? ENCODER.encode(content) : content;
		return [...headers, tarEntry({ mode, mtime, name, type: 'file' }, data)];
	});

	const head = concatBytes([
		...entries,
		tarHeader({
			mode: 0o644,
			mtime,
			name: 'package.tgz',
			size: packageSize,
			type: 'file',
		}),
	]);

	const padding = tarPadding(packageSize);
	const tail = concatBytes([
		new Uint8Array(padding),
		tarEnd(head.length + packageSize + padding),
	]);

	return { head, size: head.length + packageSize + tail.length, tail };
}

/**
 * Streams an SPK: the head, `packageTgz` as it downloads, then the tail.
 * `FixedLengthStream` errors the stream if `packageTgz` is not the size the
 * layout was made for.
 */
export function streamSpk(
	layout: SpkLayout,
	packageTgz: ReadableStream,
): ReadableStream<Uint8Array> {
	const { readable, writable } = new FixedLengthStream(layout.size);

	const write = async (): Promise<void> => {
		const headWriter = writable.getWriter();
		await headWriter.write(layout.head);
		headWriter.releaseLock();

		await packageTgz.pipeTo(writable, { preventClose: true });

		const tailWriter = writable.getWriter();
		await tailWriter.write(layout.tail);
		await tailWriter.close();
	};

	// A failure errors `readable`, which is where the reader sees it.
	write().catch(() => undefined);

	return readable;
}

/**
 * Builds an SPK once to hash it, and hashes its `package.tgz` with SHA-256 on
 * the way through, so the caller can check it against what upstream
 * publishes before trusting the `md5`.
 */
export async function digestSpkBuild(
	layout: SpkLayout,
	packageTgz: ReadableStream,
): Promise<Result<{ digest: SpkDigest; packageSha256: string }, Error>> {
	const [forSpk, forCheck] = packageTgz.tee();
	const sha256 = new crypto.DigestStream('SHA-256');

	const [digest, packageSha256] = await Promise.all([
		digestSpk(streamSpk(layout, forSpk)),
		forCheck.pipeTo(sha256).then(
			async () => toHex(await sha256.digest),
			() => undefined,
		),
	]);
	if (digest.isErr()) return digest;
	if (!packageSha256) return Result.err(new Error('package.tgz failed mid-stream'));

	return Result.ok({ digest: digest.value, packageSha256 });
}

/** Hashes a layout's head, so a cache key changes whenever the packaging does. */
export async function hashLayout(layout: SpkLayout): Promise<string> {
	return toHex(await crypto.subtle.digest('SHA-256', layout.head));
}
