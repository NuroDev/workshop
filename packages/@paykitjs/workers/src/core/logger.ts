export type LogLevel = 'debug' | 'error' | 'info' | 'silent' | 'warn';

export interface PayKitLogger {
	debug(msg: string, data?: Record<string, unknown>): void;
	error(msg: string, data?: Record<string, unknown>): void;
	info(msg: string, data?: Record<string, unknown>): void;
	warn(msg: string, data?: Record<string, unknown>): void;
}

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
	debug: 0,
	error: 3,
	info: 1,
	silent: 4,
	warn: 2,
};

export function createLogger(level: LogLevel = 'info'): PayKitLogger {
	const minPriority = LOG_LEVEL_PRIORITY[level];

	function shouldLog(msgLevel: LogLevel): boolean {
		return LOG_LEVEL_PRIORITY[msgLevel] >= minPriority;
	}

	function formatMessage(
		msgLevel: string,
		msg: string,
		data?: Record<string, unknown>,
	): string {
		const prefix = `[paykit:${msgLevel}]`;
		if (data && Object.keys(data).length > 0) {
			return `${prefix} ${msg} ${JSON.stringify(data)}`;
		}
		return `${prefix} ${msg}`;
	}

	return {
		debug(msg, data) {
			if (shouldLog('debug')) {
				console.debug(formatMessage('debug', msg, data));
			}
		},
		error(msg, data) {
			if (shouldLog('error')) {
				console.error(formatMessage('error', msg, data));
			}
		},
		info(msg, data) {
			if (shouldLog('info')) {
				console.info(formatMessage('info', msg, data));
			}
		},
		warn(msg, data) {
			if (shouldLog('warn')) {
				console.warn(formatMessage('warn', msg, data));
			}
		},
	};
}
