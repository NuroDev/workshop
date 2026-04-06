const WASM_BASE64 =
	'AGFzbQEAAAABBgFgAX8BfwMCAQAHBwEDZmliAAAKHgEcACAAQQFMBEAgAA8LIABBAWsQACAAQQJrEABqCw==';

export const wasmBytes: ArrayBuffer = Uint8Array.from(atob(WASM_BASE64), (c) =>
	c.charCodeAt(0),
).buffer;
