/**
 * Generates workerd's text-format Cap'n Proto config. Text format (instead of
 * the binary config Miniflare pipes over stdin) keeps the runtime free of a
 * capnp serializer and makes the generated config trivially debuggable.
 */

/** Name of the single HTTP socket in generated configs. */
export const HTTP_SOCKET_NAME = 'http';

/** An ES module embedded into the config as inline source code. */
export interface WorkerdModule {
	esModule: string;
	name: string;
}

/** A service binding exposed on the worker's `env`. */
export interface WorkerdServiceBinding {
	name: string;
	/** Name of the target service in the same config. */
	service: string;
}

/** One worker service in the generated config. */
export interface WorkerdWorker {
	bindings?: Array<WorkerdServiceBinding>;
	compatibilityDate: string;
	compatibilityFlags?: Array<string>;
	/** The first module is the main module. */
	modules: Array<WorkerdModule>;
	name: string;
}

export interface WorkerdConfigOptions {
	/**
	 * Address of the HTTP socket, e.g. `localhost:8787`. Port `0` makes
	 * workerd pick an ephemeral port, reported via its control pipe.
	 */
	address: string;
	/** Name of the service that receives requests from the HTTP socket. */
	entryService: string;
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

function text(value: string): string {
	return `"${escapeCapnpText(value)}"`;
}

function textList(values: Array<string>): string {
	return `[${values.map(text).join(', ')}]`;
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
	for (const module of worker.modules) {
		lines.push(
			`\t\t\t\t( name = ${text(module.name)}, esModule = ${text(module.esModule)} ),`,
		);
	}
	lines.push('\t\t\t],');
	if (worker.bindings !== undefined && worker.bindings.length > 0) {
		lines.push('\t\t\tbindings = [');
		for (const binding of worker.bindings) {
			lines.push(
				`\t\t\t\t( name = ${text(binding.name)}, service = ${text(binding.service)} ),`,
			);
		}
		lines.push('\t\t\t],');
	}
	lines.push('\t\t  ) ),');
	return lines.join('\n');
}

/** Renders a complete workerd text config for the given workers and socket. */
export function generateWorkerdConfig(options: WorkerdConfigOptions): string {
	return [
		'using Workerd = import "/workerd/workerd.capnp";',
		'',
		'const config :Workerd.Config = (',
		'\tservices = [',
		...options.workers.map(renderWorker),
		'\t],',
		'\tsockets = [',
		`\t\t( name = ${text(HTTP_SOCKET_NAME)}, address = ${text(options.address)}, http = (), service = ${text(options.entryService)} ),`,
		'\t],',
		');',
		'',
	].join('\n');
}
