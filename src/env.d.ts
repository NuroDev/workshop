/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />
/// <reference types="astro-global/client" />

interface ImportMetaEnv extends Readonly<Record<string, string>> {}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}
