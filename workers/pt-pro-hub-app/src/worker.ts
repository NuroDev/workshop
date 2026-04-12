import 'reflect-metadata';
import fetchHandler from '@tanstack/react-start/server-entry';

export default {
	fetch: (request: Request) => fetchHandler.fetch(request),
} satisfies ExportedHandler<Env>;
