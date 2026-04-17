const USER_AGENTS = [
	'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15',
	'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
];

/** Picks a pseudo-random User-Agent from a small desktop pool. */
export function randomUserAgent(): string {
	const index = Math.floor(Math.random() * USER_AGENTS.length);
	return USER_AGENTS[index] ?? USER_AGENTS[0]!;
}

/** Sleeps for 50–300ms to add a bit of jitter to outbound polling. */
export function jitter(): Promise<void> {
	const BASE_MS = 50;
	const SPAN_MS = 250;
	return new Promise((resolve) =>
		setTimeout(resolve, BASE_MS + Math.floor(Math.random() * SPAN_MS)),
	);
}
