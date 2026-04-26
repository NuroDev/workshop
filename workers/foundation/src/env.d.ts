/// <reference path="../worker-configuration.d.ts" />

declare module 'cloudflare:workers' {
	interface Env extends Omit<CloudflareEnv, never> {}
}

declare module '*.svg?react' {
	import type { FunctionComponent, SVGProps } from 'react';
	const ReactComponent: FunctionComponent<SVGProps<SVGSVGElement>>;
	export default ReactComponent;
}
