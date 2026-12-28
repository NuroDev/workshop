import * as z from 'zod';

/**
 * D1 returns a `BLOB` column as an array of byte values.
 */
const BlobColumnSchema = z.array(z.number()).transform((bytes) => Uint8Array.from(bytes));

const FlagColumnSchema = z.literal([0, 1]).transform((flag) => flag === 1);

const StoredEntrySchema = z.object({
	blob_id: z.string().nullable(),
	blob_object: z.string(),
	blob_size: z.int(),
	value_object: z.string(),
	value_size: z.int(),
});

export type StoredEntry = z.infer<typeof StoredEntrySchema>;

export const StoredEntryRowsSchema = z.array(StoredEntrySchema);

const ScopeSchema = z.object({
	branch: z.string(),
	endpoint: z.string(),
	policy_version: z.int(),
	pull_requests: FlagColumnSchema,
	repository_id: z.string(),
	repository_owner_id: z.string(),
	scope_id: z.string(),
	writes_enabled: FlagColumnSchema,
});

export type Scope = z.infer<typeof ScopeSchema>;

export const ScopeRowsSchema = z.array(ScopeSchema);

export const SelectionRowsSchema = z.array(
	z.discriminatedUnion('kind', [
		StoredEntrySchema.extend({
			kind: z.literal('exact'),
		}),
		z.object({
			key: BlobColumnSchema,
			kind: z.literal('fallback'),
		}),
	]),
);

const ExpiredGenerationSchema = z.object({
	blob_object: z.string(),
	generation_id: z.string(),
	upload_id: z.string().nullable(),
	value_object: z.string(),
});

export type ExpiredGeneration = z.infer<typeof ExpiredGenerationSchema>;

export const ExpiredGenerationRowsSchema = z.array(ExpiredGenerationSchema);

export const AssociationRowsSchema = z.array(
	z.object({
		scope_id: z.string(),
		secondary_key: BlobColumnSchema,
	}),
);
