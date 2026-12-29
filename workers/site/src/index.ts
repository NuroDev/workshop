import { DEFAULT_DESIGN, DESIGNS } from '#/designs.ts';
import { createGateway } from '#/gateway.ts';

export default {
	fetch: createGateway({
		defaultDesign: DEFAULT_DESIGN,
		designs: DESIGNS,
	}),
} satisfies ExportedHandler<Env>;
