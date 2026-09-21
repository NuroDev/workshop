import * as v from 'valibot';

const id = v.pipe(v.number(), v.safeInteger(), v.minValue(1));
const name = v.pipe(v.string(), v.regex(/^[\w.-]+$/));
const ItemSchema = v.object({
	number: id,
	pull_request: v.optional(v.unknown()),
});

export const WebhookHeadersSchema = v.object({
	'x-github-delivery': v.pipe(v.string(), v.minLength(1), v.maxLength(100)),
	'x-github-event': v.string(),
});

export const WebhookSchema = v.object({
	action: v.string(),
	comment: v.optional(
		v.object({
			body: v.string(),
			user: v.object({
				login: v.pipe(v.string(), v.minLength(1)),
				type: v.string(),
			}),
		}),
	),
	installation: v.object({ id }),
	issue: v.optional(ItemSchema),
	pull_request: v.optional(ItemSchema),
	repository: v.object({
		id,
		name,
		owner: v.object({
			login: name,
		}),
	}),
});
