import { describe, it } from 'vite-plus/test';

import { resolveArchFamily } from '#/lib/platform.ts';

describe('resolveArchFamily', () => {
	it.for([
		{ family: 'armv7', platform: 'alpine4k' },
		{ family: 'armv7', platform: 'armada38x' },
		{ family: 'armv7', platform: 'armv7' },
		{ family: 'armv7', platform: 'monaco' },
		{ family: 'armv8', platform: 'aarch64' },
		{ family: 'armv8', platform: 'armv8' },
		{ family: 'armv8', platform: 'rtd1296' },
		{ family: 'armv8', platform: 'rtd1619b' },
		{ family: 'i686', platform: 'evansport' },
		{ family: 'i686', platform: 'i686' },
		{ family: 'x86_64', platform: 'apollolake' },
		{ family: 'x86_64', platform: 'epyc7003ntb' },
		{ family: 'x86_64', platform: 'geminilake' },
		{ family: 'x86_64', platform: 'v1000' },
		{ family: 'x86_64', platform: 'x64' },
		{ family: 'x86_64', platform: 'x86' },
		{ family: 'x86_64', platform: 'x86_64' },
	])('puts $platform in $family', ({ family, platform }, { expect }) => {
		const resolved = resolveArchFamily(platform);
		expect(resolved).toBe(family);
	});

	it.for([
		{
			name: 'an ARMv5 platform',
			platform: '88f6281',
		},
		{
			name: 'an ARMv7 platform with no hardware floating point',
			platform: 'hi3535',
		},
		{
			name: 'a PowerPC platform',
			platform: 'qoriq',
		},
		{
			name: 'an ARMv7 router',
			platform: 'northstarplus',
		},
		{
			name: 'an ARMv8 router',
			platform: 'cypress',
		},
		{
			name: 'an unknown platform',
			platform: 'constructor',
		},
	])('puts $platform, $name, in no family', ({ platform }, { expect }) => {
		const resolved = resolveArchFamily(platform);
		expect(resolved).toBeNull();
	});
});
