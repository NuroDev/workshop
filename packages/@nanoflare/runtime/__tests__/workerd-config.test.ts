import { describe, expect, it } from 'vitest';
import { escapeCapnpText, generateWorkerdConfig } from '~/workerd-config';

describe('escapeCapnpText', () => {
	it('escapes backslashes, quotes, and common control characters', () => {
		expect(escapeCapnpText('a\\b')).toBe('a\\\\b');
		expect(escapeCapnpText('say "hi"')).toBe('say \\"hi\\"');
		expect(escapeCapnpText('line1\nline2')).toBe('line1\\nline2');
		expect(escapeCapnpText('a\r\tb')).toBe('a\\r\\tb');
	});

	it('hex-escapes other control characters', () => {
		expect(escapeCapnpText('\u0000')).toBe('\\x00');
		expect(escapeCapnpText('\u001b')).toBe('\\x1b');
		expect(escapeCapnpText('\u007f')).toBe('\\x7f');
	});

	it('passes multi-byte UTF-8 through untouched', () => {
		expect(escapeCapnpText('héllo 世界 🚀')).toBe('héllo 世界 🚀');
	});
});

describe('generateWorkerdConfig', () => {
	const baseWorker = {
		compatibilityDate: '2026-07-21',
		modules: [{ esModule: 'export default {};', name: 'index.mjs' }],
		name: 'user:worker',
	};

	it('renders a single-worker config', () => {
		const config = generateWorkerdConfig({
			address: 'localhost:8787',
			entryService: 'user:worker',
			workers: [baseWorker],
		});

		expect(config).toContain('using Workerd = import "/workerd/workerd.capnp";');
		expect(config).toContain('name = "user:worker"');
		expect(config).toContain('compatibilityDate = "2026-07-21"');
		expect(config).toContain(
			'( name = "index.mjs", esModule = "export default {};" )',
		);
		expect(config).toContain(
			'( name = "http", address = "localhost:8787", http = (), service = "user:worker" )',
		);
	});

	it('omits compatibilityFlags and bindings when empty', () => {
		const config = generateWorkerdConfig({
			address: 'localhost:0',
			entryService: 'user:worker',
			workers: [{ ...baseWorker, bindings: [], compatibilityFlags: [] }],
		});

		expect(config).not.toContain('compatibilityFlags');
		expect(config).not.toContain('bindings');
	});

	it('renders compatibility flags and service bindings', () => {
		const config = generateWorkerdConfig({
			address: 'localhost:0',
			entryService: 'entry',
			workers: [
				{
					...baseWorker,
					bindings: [{ name: 'USER', service: 'user:worker' }],
					compatibilityFlags: ['nodejs_compat', 'no_global_navigator'],
					name: 'entry',
				},
				baseWorker,
			],
		});

		expect(config).toContain(
			'compatibilityFlags = ["nodejs_compat", "no_global_navigator"]',
		);
		expect(config).toContain('( name = "USER", service = "user:worker" )');
	});

	it('escapes module source code', () => {
		const config = generateWorkerdConfig({
			address: 'localhost:0',
			entryService: 'user:worker',
			workers: [
				{
					...baseWorker,
					modules: [
						{
							esModule: 'const s = "quoted\\n";\nexport default {};',
							name: 'index.mjs',
						},
					],
				},
			],
		});

		expect(config).toContain('const s = \\"quoted\\\\n\\";\\nexport default {};');
	});
});
