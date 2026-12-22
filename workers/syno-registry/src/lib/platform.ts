/**
 * A generic arch family. One build for a family runs on every platform in it.
 */
export type ArchFamily = 'armv7' | 'armv8' | 'i686' | 'x86_64';

// The platforms of each family, from `mk/spksrc.common/archs.mk` in SynoCommunity/spksrc
// without its SRM (router) lists. A platform that needs its own build, such as `88f6281`,
// `hi3535` or PowerPC, belongs to no family.
const ARCH_FAMILIES: ReadonlyArray<{
	family: ArchFamily;
	platforms: ReadonlyArray<string>;
}> = [
	{
		family: 'armv7',
		platforms: [
			'alpine',
			'alpine4k',
			'armada370',
			'armada375',
			'armada38x',
			'armadaxp',
			'armv7',
			'comcerto2k',
			'monaco',
		],
	},
	{
		family: 'armv8',
		platforms: ['aarch64', 'armada37xx', 'armv8', 'rtd1296', 'rtd1619b'],
	},
	{
		family: 'i686',
		platforms: ['evansport', 'i686'],
	},
	{
		family: 'x86_64',
		platforms: [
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
			'x86',
			'x86_64',
		],
	},
];

/**
 * Resolves the arch family of a platform.
 *
 * @param platform The NAS platform that Package Center reports, such as `apollolake`
 * @returns The family, or `null` for a platform in no family
 */
export function resolveArchFamily(platform: string): ArchFamily | null {
	const match = ARCH_FAMILIES.find(({ platforms }) => platforms.includes(platform));
	return match?.family ?? null;
}
