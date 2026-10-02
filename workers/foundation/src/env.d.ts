/// <reference path="../.cloudflare/types/index.d.ts" />

declare module 'cloudflare:workers' {
	interface Env extends Omit<Cloudflare.Env, never> {}
}

declare module '*.svg?react' {
	import type { FunctionComponent, SVGProps } from 'react';
	const ReactComponent: FunctionComponent<SVGProps<SVGSVGElement>>;
	export default ReactComponent;
}
