import 'preact';

declare module 'preact' {
	// Satori (via `@cf-wasm/og`) styles Open Graph images with a `tw` attribute.
	interface HTMLAttributes<RefType extends EventTarget = EventTarget> {
		tw?: string;
	}
}
