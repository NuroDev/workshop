const LOG_PREFIX = '\u001B[38;2;88;101;242m';
const LOG_SUFFIX = '\u001B[0m';

/* oxlint-disable no-console -- This is the package's logger, and the console is where a Worker's logs go. */
export const log = {
	debug: (...args: Array<unknown>): void => {
		console.debug(`${LOG_PREFIX}[gateway:debug]${LOG_SUFFIX}`, ...args);
	},
	error: (...args: Array<unknown>): void => {
		console.error(`${LOG_PREFIX}[gateway:error]${LOG_SUFFIX}`, ...args);
	},
	info: (...args: Array<unknown>): void => {
		console.info(`${LOG_PREFIX}[gateway:info]${LOG_SUFFIX}`, ...args);
	},
	warn: (...args: Array<unknown>): void => {
		console.warn(`${LOG_PREFIX}[gateway:warn]${LOG_SUFFIX}`, ...args);
	},
};
/* oxlint-enable no-console */
