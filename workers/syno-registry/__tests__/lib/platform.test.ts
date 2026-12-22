import { describe, expect, it } from 'vite-plus/test';

import { resolveArchFamily } from '#/lib/platform.ts';
import { resolveRexArch } from '#/packages/rex/index.ts';
import { resolveTailscaleArch } from '#/packages/tailscale/index.ts';

describe('resolveArchFamily', () => {
	it('maps a platform onto its arch family', () => {
		expect(resolveArchFamily('v1000')).toBe('x86_64');
		expect(resolveArchFamily('rtd1296')).toBe('armv8');
		expect(resolveArchFamily('alpine4k')).toBe('armv7');
		expect(resolveArchFamily('evansport')).toBe('i686');
	});

	it('resolves a family name to itself', () => {
		expect(resolveArchFamily('x86_64')).toBe('x86_64');
		expect(resolveArchFamily('armv8')).toBe('armv8');
	});

	it('returns undefined for a platform in no family', () => {
		expect(resolveArchFamily('armada38x')).toBeUndefined();
		expect(resolveArchFamily('qoriq')).toBeUndefined();
		expect(resolveArchFamily('toString')).toBeUndefined();
	});
});

describe('resolveTailscaleArch', () => {
	it('keeps a platform Tailscale builds for by name', () => {
		expect(resolveTailscaleArch('armada38x')).toBe('armada38x');
		expect(resolveTailscaleArch('88f6282')).toBe('88f6282');
		expect(resolveTailscaleArch('x86_64')).toBe('x86_64');
	});

	it('maps a platform onto the generic build that covers it', () => {
		expect(resolveTailscaleArch('apollolake')).toBe('x86_64');
		expect(resolveTailscaleArch('epyc7003')).toBe('x86_64');
		expect(resolveTailscaleArch('rtd1296')).toBe('armv8');
		expect(resolveTailscaleArch('evansport')).toBe('i686');
		expect(resolveTailscaleArch('alpine4k')).toBe('armv7');
	});

	it('returns undefined for a platform Tailscale does not build for', () => {
		expect(resolveTailscaleArch('qoriq')).toBeUndefined();
		expect(resolveTailscaleArch('ppc853x')).toBeUndefined();
		expect(resolveTailscaleArch('not-a-platform')).toBeUndefined();
	});
});

describe('resolveRexArch', () => {
	it('maps x86_64 and armv8 platforms onto the Linux builds Rex ships', () => {
		expect(resolveRexArch('v1000')).toEqual({ dsm: 'x86_64', rex: 'amd64' });
		expect(resolveRexArch('geminilake')).toEqual({ dsm: 'x86_64', rex: 'amd64' });
		expect(resolveRexArch('rtd1296')).toEqual({ dsm: 'armv8', rex: 'arm64' });
		expect(resolveRexArch('armada37xx')).toEqual({ dsm: 'armv8', rex: 'arm64' });
	});

	it('returns undefined for a platform Rex does not build for', () => {
		expect(resolveRexArch('armada38x')).toBeUndefined();
		expect(resolveRexArch('evansport')).toBeUndefined();
		expect(resolveRexArch('qoriq')).toBeUndefined();
		expect(resolveRexArch('not-a-platform')).toBeUndefined();
	});
});
