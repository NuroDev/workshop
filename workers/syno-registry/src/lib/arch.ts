/**
 * Package Center reports the NAS *platform* it runs on (`apollolake`,
 * `rtd1296`, `armada38x`), while Tailscale names its packages after the
 * generic architecture each was built for. Platform groupings come from
 * spksrc's `mk/spksrc.common/archs.mk`, the Tailscale names from
 * `release/dist/synology/targets.go`.
 */

/** Architectures Tailscale publishes an SPK for, which need no translation. */
const TAILSCALE_ARCHS = new Set([
	'88f6281',
	'88f6282',
	'alpine',
	'armada370',
	'armada375',
	'armada38x',
	'armadaxp',
	'armv5',
	'armv7',
	'armv8',
	'comcerto2k',
	'hi3535',
	'i686',
	'monaco',
	'x86_64',
]);

/**
 * Platforms covered by one of Tailscale's generic builds. PowerPC platforms
 * (`powerpc`, `ppc824x`, `ppc853x`, `ppc854x`, `qoriq`) are absent on purpose.
 * Tailscale ships no build for them.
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

const PLATFORM_ARCHS: Record<string, string> = Object.fromEntries(
	Object.entries(ARCH_FAMILIES).flatMap(([arch, platforms]) =>
		platforms.map((platform) => [platform, arch]),
	),
);

/**
 * Resolves the Tailscale SPK architecture for a Synology-reported platform, or
 * `undefined` when Tailscale publishes no package for it.
 */
export function resolveTailscaleArch(platform: string): string | undefined {
	if (TAILSCALE_ARCHS.has(platform)) return platform;
	return PLATFORM_ARCHS[platform];
}

/**
 * Rex's Linux builds, keyed by the DSM arch family each runs on. Rex names
 * them after Go's architectures. It ships nothing for 32-bit ARM or x86.
 */
const REX_ARCHS = {
	armv8: 'arm64',
	x86_64: 'amd64',
} as const;

export type RexDsmArch = keyof typeof REX_ARCHS;

export interface RexArch {
	/** The arch family the SPK's `INFO` declares, and DSM installs it on. */
	dsm: RexDsmArch;
	/** The architecture in Rex's artifact name, such as `rex-linux-amd64.tar.gz`. */
	rex: (typeof REX_ARCHS)[RexDsmArch];
}

/** Narrows a string to one of the arch families Rex builds for. */
export function isRexDsmArch(arch: string): arch is RexDsmArch {
	return Object.hasOwn(REX_ARCHS, arch);
}

/**
 * Resolves the Rex build for a Synology-reported platform through the same
 * platform families Tailscale uses, or `undefined` when Rex publishes no
 * Linux build for it.
 */
export function resolveRexArch(platform: string): RexArch | undefined {
	const family = resolveTailscaleArch(platform);
	if (!family || !isRexDsmArch(family)) return undefined;
	return { dsm: family, rex: REX_ARCHS[family] };
}
