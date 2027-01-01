import * as z from 'zod';

const BytesSchema = z.instanceof(Uint8Array);

export const FetchRequestSchema = z.object({
	key: BytesSchema,
	secondary_key: BytesSchema,
});

export const StoreMetadataSchema = FetchRequestSchema.extend({
	value: BytesSchema,
});
