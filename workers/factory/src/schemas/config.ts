import { toJsonSchema, type JsonSchema } from '@valibot/to-json-schema';
import * as v from 'valibot';

const toggle = v.optional(v.boolean(), false);

const FixConfigSchema = v.strictObject({
	enabled: toggle,
	publish: toggle,
	workflow: v.optional(
		v.pipe(v.string(), v.regex(/^[a-zA-Z0-9_-]+\.ya?ml$/)),
		'factory-preview.yml',
	),
});

const UploadConfigSchema = v.strictObject({
	enabled: toggle,
	retentionDays: v.optional(
		v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(30)),
		7,
	),
});

const ReproductionConfigSchema = v.strictObject({
	enabled: toggle,
	upload: v.optional(UploadConfigSchema, {}),
});

const IssuesConfigSchema = v.strictObject({
	applyLabels: toggle,
	applyType: toggle,
	enabled: v.optional(v.boolean(), true),
	fix: v.optional(FixConfigSchema, {}),
	reproduction: v.optional(ReproductionConfigSchema, {}),
});

/** Repository configuration is also the source for the public JSON Schema. */
export const ConfigSchema = v.strictObject({
	$schema: v.optional(v.string()),
	commands: v.optional(v.strictObject({ enabled: v.optional(v.boolean(), true) }), {}),
	issues: v.optional(IssuesConfigSchema, {}),
	model: v.optional(v.pipe(v.string(), v.regex(/^cloudflare\/@cf\/[a-zA-Z0-9._/-]+$/))),
	pullRequests: v.optional(v.strictObject({ enabled: toggle }), {}),
});

export type FactoryConfig = v.InferOutput<typeof ConfigSchema>;

/** Publish the same contract used to validate repository configuration. */
export function getConfigSchema(): JsonSchema {
	return toJsonSchema(ConfigSchema);
}
