/**
 * Resolves once `read` returns something other than null, re-checking on each `notify()`.
 */
export class Waiter {
	readonly #checks = new Set<() => void>();

	notify(): void {
		for (const check of this.#checks) {
			check();
		}
	}

	async until<T>(read: () => T | null): Promise<T> {
		return new Promise((resolve) => {
			const check = (): void => {
				const value = read();
				if (value === null) return;

				this.#checks.delete(check);
				resolve(value);
			};

			this.#checks.add(check);
			check();
		});
	}
}
