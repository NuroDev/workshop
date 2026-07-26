/**
 * Generates workerd's text-format Cap'n Proto config. Text format (instead of
 * the binary config Miniflare pipes over stdin) keeps the runtime free of a
 * capnp serializer and makes the generated config trivially debuggable.
 */

import {
	normaliseWorkerSource,
	type WorkerModule,
	type WorkerModuleType,
	type WorkerSource,
} from './worker-source';

/** Default socket name when a socket is declared without one. */
export const HTTP_SOCKET_NAME = 'http';

/** capnp union field backing each module type (see `workerd.capnp`). */
const MODULE_FIELDS = {
	commonjs: { binary: false, field: 'commonJsModule' },
	data: { binary: true, field: 'data' },
	esm: { binary: false, field: 'esModule' },
	json: { binary: false, field: 'json' },
	text: { binary: false, field: 'text' },
	wasm: { binary: true, field: 'wasm' },
} as const satisfies Record<WorkerModuleType, { binary: boolean; field: string }>;

/**
 * What a binding points at.
 *
 * `service` and `kvNamespace` designate another service in the same config;
 * `text` and `json` are inline values.
 */
export type WorkerdBinding =
	| { json: string }
	| { kvNamespace: string }
	| { service: string }
	| { text: string };

/**
 * Bindings exposed on the worker's `env`, keyed by binding name.
 *
 * An object rather than a list so a name can only ever point at one
 * resource — the shape enforces it instead of a convention.
 */
export type WorkerdBindings = Record<string, WorkerdBinding>;

/** One worker service in the generated config. */
export interface WorkerdWorker {
	bindings?: WorkerdBindings;
	compatibilityDate: string;
	compatibilityFlags?: Array<string>;
	name: string;
	/** Already-bundled worker code; the first module is the main module. */
	source: WorkerSource;
}

/** A socket workerd listens on, forwarding requests to `service`. */
export interface WorkerdSocket {
	/**
	 * Address to listen on, e.g. `localhost:8787`. Port `0` makes workerd pick
	 * an ephemeral port, reported via its control pipe.
	 */
	address: string;
	/** Unique socket name; the control pipe reports readiness under it. */
	name: string;
	/** Name of the service that handles requests on this socket. */
	service: string;
}

export interface WorkerdConfigOptions {
	sockets: Array<WorkerdSocket>;
	workers: Array<WorkerdWorker>;
}

/**
 * Escapes a string for use inside a double-quoted Cap'n Proto text literal.
 * Cap'n Proto text supports C-style escapes; anything else (including
 * multi-byte UTF-8) passes through untouched.
 */
export function escapeCapnpText(value: string): string {
	let escaped = '';
	for (const char of value) {
		if (char === '\\') {
			escaped += '\\\\';
		} else if (char === '"') {
			escaped += '\\"';
		} else if (char === '\n') {
			escaped += '\\n';
		} else if (char === '\r') {
			escaped += '\\r';
		} else if (char === '\t') {
			escaped += '\\t';
		} else {
			const code = char.codePointAt(0) ?? 0;
			escaped +=
				code < 0x20 || code === 0x7f
					? `\\x${code.toString(16).padStart(2, '0')}`
					: char;
		}
	}
	return escaped;
}

/**
 * Encodes bytes as a Cap'n Proto `Data` literal (`0x"aa bb"`). Verified
 * against workerd: such a literal arrives in the worker as an `ArrayBuffer`.
 */
export function encodeCapnpData(bytes: Uint8Array): string {
	const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join(' ');
	return `0x"${hex}"`;
}

function text(value: string): string {
	return `"${escapeCapnpText(value)}"`;
}

function textList(values: Array<string>): string {
	return `[${values.map(text).join(', ')}]`;
}

function renderModule(module: WorkerModule): string {
	const { binary, field } = MODULE_FIELDS[module.type ?? 'esm'];
	if (binary) {
		const bytes =
			typeof module.content === 'string'
				? new TextEncoder().encode(module.content)
				: module.content;
		return `\t\t\t\t( name = ${text(module.name)}, ${field} = ${encodeCapnpData(bytes)} ),`;
	}

	if (typeof module.content !== 'string') {
		throw new TypeError(
			`Module "${module.name}" has type "${module.type ?? 'esm'}", which needs string content.`,
		);
	}

	return `\t\t\t\t( name = ${text(module.name)}, ${field} = ${text(module.content)} ),`;
}

function renderBinding(name: string, binding: WorkerdBinding): string {
	const target =
		'service' in binding
			? `service = ${text(binding.service)}`
			: 'kvNamespace' in binding
				? `kvNamespace = ${text(binding.kvNamespace)}`
				: 'json' in binding
					? `json = ${text(binding.json)}`
					: `text = ${text(binding.text)}`;
	return `\t\t\t\t( name = ${text(name)}, ${target} ),`;
}

function renderWorker(worker: WorkerdWorker): string {
	const lines = [
		`\t\t( name = ${text(worker.name)},`,
		'\t\t  worker = (',
		`\t\t\tcompatibilityDate = ${text(worker.compatibilityDate)},`,
	];
	if (worker.compatibilityFlags !== undefined && worker.compatibilityFlags.length > 0) {
		lines.push(`\t\t\tcompatibilityFlags = ${textList(worker.compatibilityFlags)},`);
	}
	lines.push('\t\t\tmodules = [');
	for (const module of normaliseWorkerSource(worker.source)) {
		lines.push(renderModule(module));
	}
	lines.push('\t\t\t],');
	const bindings = Object.entries(worker.bindings ?? {});
	if (bindings.length > 0) {
		lines.push('\t\t\tbindings = [');
		for (const [name, binding] of bindings) {
			lines.push(renderBinding(name, binding));
		}
		lines.push('\t\t\t],');
	}
	lines.push('\t\t  ) ),');
	return lines.join('\n');
}

function renderSocket(socket: WorkerdSocket): string {
	return `\t\t( name = ${text(socket.name)}, address = ${text(socket.address)}, http = (), service = ${text(
		socket.service,
	)} ),`;
}

/** Renders a complete workerd text config for the given workers and sockets. */
export function generateWorkerdConfig(options: WorkerdConfigOptions): string {
	return [
		'using Workerd = import "/workerd/workerd.capnp";',
		'',
		'const config :Workerd.Config = (',
		'\tservices = [',
		...options.workers.map(renderWorker),
		'\t],',
		'\tsockets = [',
		...options.sockets.map(renderSocket),
		'\t],',
		');',
		'',
	].join('\n');
}
