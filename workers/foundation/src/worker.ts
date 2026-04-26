import 'reflect-metadata';
import fetchHandler from '@tanstack/react-start/server-entry';
import { scheduledHandler } from '~/scheduled';

export { ApiWorker } from '~/api';
export { DataExportWorkflow } from '~/workflows/data-export.workflow';

export default {
	fetch: (request) => fetchHandler.fetch(request),
	scheduled: scheduledHandler.scheduled,
} satisfies ExportedHandler<Env>;
