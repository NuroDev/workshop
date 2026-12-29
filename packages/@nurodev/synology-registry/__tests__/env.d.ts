import type registry from '#/tests/worker.ts';

declare global {
	namespace Cloudflare {
		interface GlobalProps {
			mainModule: {
				default: typeof registry;
			};
		}
	}
}
