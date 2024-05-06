// All named exports here should map to a HTML element tag name.
// For example, `export { default as code } from './Code.astro'` would map to `<code>` in markdown.

import { default as img } from './Image.astro';

import { default as h1 } from './Headings/h1.astro';
import { default as h2 } from './Headings/h2.astro';
import { default as h3 } from './Headings/h3.astro';

export const Components = {
	h1,
	h2,
	h3,
	img,
};
