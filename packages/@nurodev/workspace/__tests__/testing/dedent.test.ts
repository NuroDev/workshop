import { describe, it } from 'vite-plus/test';

import { dedent } from '#/testing/dedent.ts';

describe('dedent', () => {
	it('strips the blank edge lines and the indentation the lines share', ({
		expect,
	}) => {
		const code = dedent /* javascript */ `
			if (ready) {
				run();
			}
		`;

		expect(code).toBe('if (ready) {\n\trun();\n}');
	});

	it('ignores blank lines when it measures the shared indentation', ({ expect }) => {
		const code = dedent /* javascript */ `
			first();

			second();
		`;

		expect(code).toBe('first();\n\nsecond();');
	});

	it('interpolates values before it measures the indentation', ({ expect }) => {
		const name = 'run';
		const code = dedent /* javascript */ `
			${name}();
		`;

		expect(code).toBe('run();');
	});
});
