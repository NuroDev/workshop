/**
 * Package Center reports the NAS *platform* it runs on (`apollolake`,
 * `rtd1296`, `armada38x`), while packages are built per arch family. The
 * groupings come from spksrc's `mk/spksrc.common/archs.mk`.
 *
 * PowerPC platforms (`powerpc`, `ppc824x`, `ppc853x`, `ppc854x`, `qoriq`) and
 * the 32-bit Marvell platforms (`armada370`, `armada38x`, ...) belong to no
 * family, so only a package built for each of them by name can serve them.
 */
const ARCH_FAMILIES = {
	armv7: ['alpine4k', 'dakota', 'hawkeye', 'ipq806x', 'northstarplus'],
	armv8: ['aarch64', 'armada37xx', 'cypress', 'rtd1296', 'rtd1619b'],
	i686: ['evansport', 'x86'],
	x86_64: [
		'apollolake',
		'avoton',
		'braswell',
		'broadwell',
		'broadwellnk',
		'broadwellnkv2',
		'broadwellntbap',
		'bromolow',
		'cedarview',
		'denverton',
		'dockerx64',
		'epyc7002',
		'epyc7003',
		'epyc7003ntb',
		'geminilake',
		'geminilakenk',
		'grantley',
		'kvmx64',
		'purley',
		'r1000',
		'r1000nk',
		'v1000',
		'v1000nk',
		'x64',
	],
} satisfies Record<string, Array<string>>;

/** A generic arch family, the value an SPK's `INFO` `arch` field names. */
export type ArchFamily = keyof typeof ARCH_FAMILIES;

const PLATFORM_FAMILIES = new Map<string, ArchFamily>(
	Object.entries(ARCH_FAMILIES).flatMap(([family, platforms]) =>
		platforms.map((platform): [string, ArchFamily] => [
			platform,
			family as ArchFamily,
		]),
	),
);

/** Narrows a string to one of the arch families. */
export function isArchFamily(value: string): value is ArchFamily {
	return Object.hasOwn(ARCH_FAMILIES, value);
}

/**
 * Resolves the arch family a Synology-reported platform belongs to, or
 * `undefined` when it belongs to none. A family name resolves to itself.
 */
export function resolveArchFamily(platform: string): ArchFamily | undefined {
	if (isArchFamily(platform)) return platform;
	return PLATFORM_FAMILIES.get(platform);
}
