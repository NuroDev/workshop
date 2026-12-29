import type { PackageInfo } from '@nurodev/synology-registry';
import {
	encodeTarEnd,
	encodeTarFile,
	encodeTarHeader,
	getTarPadding,
} from '@nurodev/synology-registry/tar';
import { Result, TaggedError } from 'better-result';

import type { Artifact } from '#/packages/rex/schemas/release.schema.ts';

const OS_MIN_VER = '7.0-40000';

const ENCODER = new TextEncoder();

const NOOP_SCRIPT = '#!/bin/sh\n\nexit 0\n';

// DSM links `/usr/local/bin` only while a package runs, so Rex starts and stops nothing.
const START_STOP_STATUS = `#!/bin/sh

ENABLED="\${SYNOPKG_PKGVAR}/enabled"

case "$1" in
	start)
		touch "$ENABLED"
		;;
	stop)
		rm -f "$ENABLED"
		;;
	status)
		[ -f "$ENABLED" ] || exit 3
		;;
esac

exit 0
`;

// Rex runs `rex open` when it is called as `rex-open`.
const POSTINST = `#!/bin/sh

ln -sf rex "\${SYNOPKG_PKGDEST}/rex-open"
`;

const PRIVILEGE = {
	defaults: {
		'run-as': 'package',
	},
};

const RESOURCE = {
	'usr-local-linker': {
		bin: ['rex', 'rex-open'],
	},
};

/**
 * The bytes of a `.spk` around an upstream `.tar.gz`. Rex's archive holds only the `rex`
 * binary, so it is the `package.tgz` byte for byte, between `head` and `tail`.
 */
export interface SpkLayout {
	artifact: Artifact;
	head: Uint8Array<ArrayBuffer>;
	size: number;
	tail: Uint8Array<ArrayBuffer>;
}

/**
 * The artifact did not match the SHA-256 that its release lists.
 */
export class ArtifactChecksumError extends TaggedError('ArtifactChecksumError')<{
	message: string;
	url: string;
}> {
	constructor(args: { url: string }) {
		super({
			message: `Failed the SHA-256 check of ${args.url}`,
			url: args.url,
		});
	}
}

/**
 * Lays out the `.spk` of one release for one arch. Every mtime is the release's, so the
 * same release always gives the same bytes.
 */
export function layoutSpk(options: {
	arch: string;
	artifact: Artifact;
	createdAt: Date;
	icons: {
		large: Uint8Array;
		small: Uint8Array;
	};
	info: PackageInfo;
	version: string;
}): SpkLayout {
	const { arch, artifact, createdAt, icons, info, version } = options;
	const mtime = Math.floor(createdAt.getTime() / 1_000);

	const file = (name: string, content: string | Uint8Array, mode = 0o644): Uint8Array =>
		encodeTarFile(
			{
				mode,
				mtime,
				name,
			},
			typeof content === 'string' ? ENCODER.encode(content) : content,
		);
	const directory = (name: string): Uint8Array =>
		encodeTarHeader({
			mode: 0o755,
			mtime,
			name,
			size: 0,
			type: 'directory',
		});
	const script = (name: string, content: string): Uint8Array =>
		file(`scripts/${name}`, content, 0o755);

	const head = concatBytes([
		file(
			'INFO',
			formatInfo({
				arch,
				create_time: formatCreateTime(createdAt),
				description: info.desc,
				displayname: info.dname,
				distributor: info.distributor,
				distributor_url: info.distributor_url,
				maintainer: info.maintainer,
				maintainer_url: info.maintainer_url,
				os_min_ver: OS_MIN_VER,
				package: info.package,
				silent_install: 'yes',
				silent_uninstall: 'yes',
				silent_upgrade: 'yes',
				thirdparty: 'yes',
				version,
			}),
		),
		file('PACKAGE_ICON.PNG', icons.small),
		file('PACKAGE_ICON_256.PNG', icons.large),
		directory('conf/'),
		file('conf/privilege', `${JSON.stringify(PRIVILEGE, null, '\t')}\n`),
		file('conf/resource', `${JSON.stringify(RESOURCE, null, '\t')}\n`),
		directory('scripts/'),
		script('postinst', POSTINST),
		script('postuninst', NOOP_SCRIPT),
		script('postupgrade', NOOP_SCRIPT),
		script('preinst', NOOP_SCRIPT),
		script('preuninst', NOOP_SCRIPT),
		script('preupgrade', NOOP_SCRIPT),
		script('start-stop-status', START_STOP_STATUS),
		encodeTarHeader({
			mode: 0o644,
			mtime,
			name: 'package.tgz',
			size: artifact.size,
			type: 'file',
		}),
	]);

	const padding = getTarPadding(artifact.size);
	const tail = concatBytes([
		new Uint8Array(padding),
		encodeTarEnd(head.length + artifact.size + padding),
	]);

	return {
		artifact,
		head,
		size: head.length + artifact.size + tail.length,
		tail,
	};
}

/**
 * Names the exact bytes of a layout: everything around the artifact, and the artifact's
 * SHA-256.
 */
export async function fingerprintSpk(layout: SpkLayout): Promise<string> {
	const digest = await crypto.subtle.digest(
		'SHA-256',
		concatBytes([layout.head, ENCODER.encode(layout.artifact.sha256), layout.tail]),
	);
	return new Uint8Array(digest).toHex().slice(0, 16);
}

/**
 * Streams the `.spk` around the artifact as it downloads. The stream errors when the
 * artifact is not the size or SHA-256 that its release lists, so DSM never gets a package
 * around bytes the publisher did not release.
 */
export function streamSpk(
	layout: SpkLayout,
	artifact: ReadableStream,
): ReadableStream<Uint8Array> {
	const { readable, writable } = new FixedLengthStream(layout.size);
	const [forSpk, forChecksum] = artifact.tee();
	const checksum = new crypto.DigestStream('SHA-256');

	const write = async (): Promise<void> => {
		const headWriter = writable.getWriter();
		await headWriter.write(layout.head);
		headWriter.releaseLock();

		const [sha256] = await Promise.all([
			checksum.digest,
			forChecksum.pipeTo(checksum),
			forSpk.pipeTo(writable, {
				preventClose: true,
			}),
		]);
		if (new Uint8Array(sha256).toHex() !== layout.artifact.sha256) {
			await writable.abort(
				new ArtifactChecksumError({
					url: layout.artifact.downloadUrl,
				}),
			);
			return;
		}

		const tailWriter = writable.getWriter();
		await tailWriter.write(layout.tail);
		await tailWriter.close();
	};

	// A failed write also errors `readable`, so its reader reports the failure.
	void Result.tryPromise(write);

	return readable;
}

function formatInfo(fields: Record<string, string>): string {
	return Object.entries(fields)
		.map(([key, value]) => `${key}="${value}"\n`)
		.join('');
}

function formatCreateTime(date: Date): string {
	const iso = date.toISOString();
	return `${iso.slice(0, 10).replaceAll('-', '')}-${iso.slice(11, 19)}`;
}

function concatBytes(parts: ReadonlyArray<Uint8Array>): Uint8Array<ArrayBuffer> {
	const joined = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
	let offset = 0;
	for (const part of parts) {
		joined.set(part, offset);
		offset += part.length;
	}
	return joined;
}
