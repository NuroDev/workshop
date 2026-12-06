const LOG_PREFIX = '\u001b[38;2;88;101;242m';
const LOG_SUFFIX = '\u001b[0m';

export const log = {
	debug: (...args: Array<unknown>) =>
		console.debug(`${LOG_PREFIX}[gateway:debug]${LOG_SUFFIX}`, ...args),
	error: (...args: Array<unknown>) =>
		console.error(`${LOG_PREFIX}[gateway:error]${LOG_SUFFIX}`, ...args),
	info: (...args: Array<unknown>) =>
		console.info(`${LOG_PREFIX}[gateway:info]${LOG_SUFFIX}`, ...args),
	warn: (...args: Array<unknown>) =>
		console.warn(`${LOG_PREFIX}[gateway:warn]${LOG_SUFFIX}`, ...args),
};
