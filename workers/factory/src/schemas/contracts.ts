import * as v from 'valibot';

import { FactoryOriginSchema } from './artifacts';

export const EmptySchema = v.object({});

const text = v.pipe(v.string(), v.maxLength(3000));

/** Each suggested label carries reviewable evidence and a qualitative confidence. */
export const SuggestedLabelSchema = v.object({
	confidence: v.picklist(['high', 'medium', 'low']),
	evidence: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(500)),
	name: v.pipe(v.string(), v.minLength(1), v.maxLength(100)),
});

/** Structured classification returned by the triage agent. */
export const ClassificationSchema = v.object({
	actionability: v.picklist(['actionable', 'needs-information', 'not-actionable']),
	ignore: v.boolean(),
	labels: v.pipe(v.array(SuggestedLabelSchema), v.maxLength(20)),
	needsReproduction: v.boolean(),
	reason: text,
	summary: text,
	type: v.picklist(['Bug', 'Feature', 'Task']),
});
export type Classification = v.InferOutput<typeof ClassificationSchema>;

/** Distinguish observed behavior, irrelevant reports, and blocked attempts. */
export const ReproductionSchema = v.object({
	evidence: text,
	status: v.picklist(['reproduced', 'not-reproduced', 'not-applicable', 'blocked']),
});
export type Reproduction = v.InferOutput<typeof ReproductionSchema>;

/** Only bounded text-file edits can leave the sandbox. */
export const FixSchema = v.object({
	evidence: text,
	files: v.pipe(
		v.array(
			v.object({
				deleted: v.boolean(),
				path: v.pipe(v.string(), v.maxLength(240)),
			}),
		),
		v.maxLength(40),
	),
	status: v.picklist(['fixed', 'unable']),
});
export type Fix = v.InferOutput<typeof FixSchema>;

/** Validated webhook facts, never model-generated authorization. */
export const EventSchema = v.object({
	action: v.picklist(['classify', 'reproduce', 'preview', 'review']),
	actor: v.nullable(v.pipe(v.string(), v.minLength(1))),
	delivery: v.pipe(v.string(), v.minLength(1), v.maxLength(100)),
	installationId: v.pipe(v.number(), v.safeInteger(), v.minValue(1)),
	number: v.pipe(v.number(), v.safeInteger(), v.minValue(1)),
	origin: FactoryOriginSchema,
	owner: v.pipe(v.string(), v.regex(/^[\w.-]+$/)),
	repo: v.pipe(v.string(), v.regex(/^[\w.-]+$/)),
	repositoryId: v.pipe(v.number(), v.safeInteger(), v.minValue(1)),
});
export type FactoryEvent = v.InferOutput<typeof EventSchema>;
