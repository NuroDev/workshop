import * as v from 'valibot';

export const UnknownSchema = v.unknown();
export const AppSchema = v.object({
	slug: v.pipe(v.string(), v.regex(/^[a-zA-Z0-9_-]+$/)),
});

export const LabelSchema = v.object({
	description: v.nullable(v.string()),
	name: v.string(),
});

export const CommentIdSchema = v.object({
	id: v.number(),
});

export const CommentSchema = v.object({
	body: v.nullable(v.string()),
	id: v.number(),
	user: v.nullable(
		v.object({
			login: v.string(),
			type: v.string(),
		}),
	),
});

export const PermissionSchema = v.object({
	permission: v.string(),
	user: v.optional(
		v.object({
			permissions: v.optional(
				v.object({
					push: v.optional(v.boolean()),
				}),
			),
		}),
	),
});

export const ConfigFileSchema = v.object({
	content: v.string(),
	encoding: v.literal('base64'),
	size: v.pipe(v.number(), v.maxValue(32_768)),
});

export const RepositorySchema = v.object({
	default_branch: v.string(),
	id: v.number(),
});

export const IssueSchema = v.object({
	body: v.nullable(v.string()),
	pull_request: v.optional(v.unknown()),
	state: v.string(),
	title: v.string(),
});

export const ShaSchema = v.object({
	sha: v.pipe(v.string(), v.regex(/^[a-f0-9]{40}$/)),
});

export const RefSchema = v.object({
	object: ShaSchema,
});

export const CommitSchema = v.object({
	tree: ShaSchema,
});

export const TreeSchema = v.object({
	tree: v.array(
		v.object({
			mode: v.string(),
			path: v.string(),
			type: v.string(),
		}),
	),
	truncated: v.boolean(),
});

export const CheckRunsSchema = v.object({
	check_runs: v.array(
		v.object({
			app: v.nullable(v.object({ slug: v.string() })),
			conclusion: v.nullable(v.string()),
			head_sha: v.string(),
			output: v.object({ summary: v.nullable(v.string()) }),
			status: v.string(),
		}),
	),
});

const PackageSchema = v.object({
	name: v.pipe(
		v.string(),
		v.regex(/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/),
		v.maxLength(214),
	),
	url: v.pipe(
		v.string(),
		v.url(),
		v.maxLength(512),
		v.check((value) => {
			const url = new URL(value);
			return (
				url.protocol === 'https:' &&
				url.hostname === 'pkg.pr.new' &&
				!url.username &&
				!url.password &&
				!/[\s()[\]<>"'`\\|;&$]/.test(value)
			);
		}),
	),
});

export const PackagesSchema = v.object({
	packages: v.pipe(v.array(PackageSchema), v.minLength(1), v.maxLength(20)),
});
