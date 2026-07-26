import { describe, expect, it } from 'vitest';
import { normaliseWorkerSource } from '~/worker-source';
import {
	encodeCapnpData,
	escapeCapnpText,
	generateWorkerdConfig,
} from '~/workerd-config';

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

describe('encodeCapnpData', () => {
	it('renders bytes as a capnp Data literal', () => {
		expect(encodeCapnpData(new Uint8Array([0xde, 0xad, 0x00, 0xef]))).toBe(
			'0x"de ad 00 ef"',
		);
		expect(encodeCapnpData(new Uint8Array())).toBe('0x""');
	});
});

describe('normaliseWorkerSource', () => {
	it('accepts a bare string as a single ES module', () => {
		expect(normaliseWorkerSource('export default {};')).toStrictEqual([
			{
				content: 'export default {};',
				name: 'index.mjs',
				type: 'esm',
			},
		]);
	});

	it('defaults the module type to esm', () => {
		expect(
			normaliseWorkerSource({
				content: 'x',
				name: 'a.mjs',
			})[0]?.type,
		).toBe('esm');
	});

	it('keeps module order, first is the main module', () => {
		const modules = normaliseWorkerSource([
			{
				content: 'main',
				name: 'main.mjs',
			},
			{
				content: '{}',
				name: 'data.json',
				type: 'json',
			},
		]);
		expect(modules.map((module) => module.name)).toStrictEqual([
			'main.mjs',
			'data.json',
		]);
		expect(modules[1]?.type).toBe('json');
	});

	it('rejects an empty module list', () => {
		expect(() => normaliseWorkerSource([])).toThrow(/at least one module/);
	});
});

describe('generateWorkerdConfig', () => {
	const baseWorker = {
		compatibilityDate: '2026-07-21',
		name: 'user:worker',
		source: 'export default {};',
	};
	const socket = {
		address: 'localhost:8787',
		name: 'http',
		service: 'user:worker',
	};

	it('renders a single-worker config', () => {
		const config = generateWorkerdConfig({
			sockets: [socket],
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

	it('renders every module kind against its capnp field', () => {
		const config = generateWorkerdConfig({
			sockets: [socket],
			workers: [
				{
					...baseWorker,
					source: [
						{
							content: 'export default {};',
							name: 'main.mjs',
						},
						{
							content: 'module.exports = {};',
							name: 'legacy.cjs',
							type: 'commonjs',
						},
						{
							content: 'plain',
							name: 'a.txt',
							type: 'text',
						},
						{
							content: '{"a":1}',
							name: 'a.json',
							type: 'json',
						},
						{
							content: new Uint8Array([1, 2]),
							name: 'a.bin',
							type: 'data',
						},
						{
							content: new Uint8Array([0, 97]),
							name: 'a.wasm',
							type: 'wasm',
						},
					],
				},
			],
		});

		expect(config).toContain('esModule = "export default {};"');
		expect(config).toContain('commonJsModule = "module.exports = {};"');
		expect(config).toContain('text = "plain"');
		expect(config).toContain('json = "{\\"a\\":1}"');
		expect(config).toContain('data = 0x"01 02"');
		expect(config).toContain('wasm = 0x"00 61"');
	});

	it('rejects string content for binary module kinds only when non-string is required', () => {
		// Strings are encoded as UTF-8 bytes for binary kinds rather than rejected.
		const config = generateWorkerdConfig({
			sockets: [socket],
			workers: [
				{
					...baseWorker,
					source: {
						content: 'AB',
						name: 'a.bin',
						type: 'data',
					},
				},
			],
		});
		expect(config).toContain('data = 0x"41 42"');
	});

	it('renders each binding kind, keyed by binding name', () => {
		const config = generateWorkerdConfig({
			sockets: [socket],
			workers: [
				{
					...baseWorker,
					bindings: {
						CONFIG: { json: '{"a":1}' },
						GREETING: { text: 'hello' },
						KV: { kvNamespace: 'nanoflare:kv:demo' },
						USER: { service: 'user:other' },
					},
				},
			],
		});

		expect(config).toContain('( name = "USER", service = "user:other" )');
		expect(config).toContain('( name = "KV", kvNamespace = "nanoflare:kv:demo" )');
		expect(config).toContain('( name = "GREETING", text = "hello" )');
		expect(config).toContain('( name = "CONFIG", json = "{\\"a\\":1}" )');
	});

	it('renders bindings in declaration order', () => {
		const config = generateWorkerdConfig({
			sockets: [socket],
			workers: [
				{
					...baseWorker,
					// Deliberately unsorted: the point is that declaration order
					// survives, not alphabetical order.
					// eslint-disable-next-line sort-keys
					bindings: { ZEBRA: { text: 'z' }, ALPHA: { text: 'a' } },
				},
			],
		});

		expect(config.indexOf('"ZEBRA"')).toBeLessThan(config.indexOf('"ALPHA"'));
	});

	it('escapes binding names and values', () => {
		const config = generateWorkerdConfig({
			sockets: [socket],
			workers: [
				{
					...baseWorker,
					bindings: { 'ODD "NAME"': { text: 'say "hi"\nbye' } },
				},
			],
		});

		expect(config).toContain(
			'( name = "ODD \\"NAME\\"", text = "say \\"hi\\"\\nbye" )',
		);
	});

	it('omits the bindings block for an empty object', () => {
		const config = generateWorkerdConfig({
			sockets: [socket],
			workers: [{ ...baseWorker, bindings: {} }],
		});

		expect(config).not.toContain('bindings');
	});

	it('omits compatibilityFlags when empty', () => {
		const config = generateWorkerdConfig({
			sockets: [socket],
			workers: [{ ...baseWorker, compatibilityFlags: [] }],
		});

		expect(config).not.toContain('compatibilityFlags');
	});

	it('renders multiple sockets', () => {
		const config = generateWorkerdConfig({
			sockets: [
				socket,
				{
					address: 'localhost:0',
					name: 'admin',
					service: 'user:worker',
				},
			],
			workers: [baseWorker],
		});

		expect(config).toContain('name = "http"');
		expect(config).toContain('name = "admin"');
	});

	it('escapes module source code', () => {
		const config = generateWorkerdConfig({
			sockets: [socket],
			workers: [
				{
					...baseWorker,
					source: 'const s = "quoted\\n";\nexport default {};',
				},
			],
		});

		expect(config).toContain('const s = \\"quoted\\\\n\\";\\nexport default {};');
	});
});
