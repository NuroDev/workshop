/**
 * Strips the blank first and last lines of a multi-line snippet and the indentation its
 * lines share, so a test can indent its code to match the file around it.
 */
export function dedent(strings: TemplateStringsArray, ...values: Array<unknown>): string {
	const code = strings.reduce(
		(result, part, index) => `${result}${String(values[index - 1])}${part}`,
	);
	const lines = code
		.replace(/^\n/u, '')
		.replace(/\n\s*$/u, '')
		.split('\n');
	const indent = Math.min(
		...lines
			.filter((line) => line.trim() !== '')
			.map((line) => line.length - line.trimStart().length),
	);

	return lines.map((line) => line.slice(indent)).join('\n');
}
