// All named exports here should map to a HTML element tag name.
// For example, `export { default as code } from './Code.astro'` would map to `<code>` in markdown.

// biome-ignore lint/performance/noBarrelFile: This barrel file is small enough the impact is small.
export { default as img } from './Image.astro';

export { default as h1 } from './Headings/h1.astro';
export { default as h2 } from './Headings/h2.astro';
export { default as h3 } from './Headings/h3.astro';
