export { ValorWorkflow } from '#/workflows/valor.workflow.ts';

export default {
	fetch: () =>
		new Response(null, {
			status: 404,
		}),
} satisfies ExportedHandler<Env>;
