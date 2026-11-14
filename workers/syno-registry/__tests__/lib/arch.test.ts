import { describe, expect, it } from 'vite-plus/test';

import { resolveTailscaleArch } from '#/lib/arch.ts';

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
