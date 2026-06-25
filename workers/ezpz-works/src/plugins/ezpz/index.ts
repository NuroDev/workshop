/**
 * EZ.PZ Works plugin (inline, template-local).
 *
 * Two responsibilities:
 *
 * 1. Registers the Portable Text block types that make up the landing page
 *    (hero, trust strip, services, quote). Editors insert and edit these in
 *    the admin's Portable Text editor; Block Kit `fields` describe the form.
 *
 * 2. Captures quote-request form submissions into plugin storage so they show
 *    up in the admin. The public form POSTs JSON to the `quote` route at
 *    `/_emdash/api/plugins/ezpz/quote`; the handler validates with Zod and
 *    writes a row to the `quote_requests` storage collection.
 *
 * Block Kit constraints (same as the stock marketing template):
 *
 * - No object-group element, so nested shapes are flattened to sibling fields
 *   (e.g. a CTA's { label, url } becomes ctaLabel + ctaUrl). The renderer reads
 *   the flat keys.
 * - Repeater sub-fields are scalar only (text_input, number_input, select,
 *   toggle); no nested repeaters or media pickers.
 * - Image fields are hand-entered URL strings; when blank the renderer falls
 *   back to a labelled placeholder panel.
 */

import { z } from 'astro/zod';
import { definePlugin } from 'emdash';
import type {
	PluginContext,
	PluginDefinition,
	PluginStorageConfig,
	ResolvedPlugin,
} from 'emdash';

import seed from '../../../seed/seed.json';

/** Services offered, used to populate the quote form's service <select>. */
export const SERVICE_OPTIONS = [
	'Garden design & landscaping',
	'Patios, paving & driveways',
	'Planting & garden clearance',
	'Turfing & artificial grass',
] as const;

/**
 * Validated shape of a quote-request submission. Single source of truth for
 * both the route input and the stored record.
 */
export const QuoteRequestSchema = z.object({
	details: z.string().trim().max(2000).optional().default(''),
	name: z.string().trim().min(1, 'Please enter your name').max(120),
	phone: z.string().trim().min(1, 'Please enter a phone number').max(40),
	postcode: z.string().trim().max(12).optional().default(''),
	service: z.string().trim().max(80).optional().default(''),
});

export type QuoteRequest = z.infer<typeof QuoteRequestSchema>;

interface StoredQuoteRequest extends QuoteRequest {
	status: 'new' | 'contacted' | 'archived';
	createdAt: string;
}

/**
 * Ensure the home page exists in the CMS, populated from seed/seed.json.
 *
 * EmDash's runtime auto-seed applies the schema but not the seed content, so a
 * fresh database has no editable `home` page. This runs on plugin install (and
 * activate, for idempotency): if no `home` page exists yet, it creates one from
 * the seed blocks so the copy is managed in the admin from the first deploy.
 */
async function ensureHomePage(_event: unknown, ctx: PluginContext): Promise<void> {
	const content = ctx.content;
	if (!content?.create) return;

	try {
		const { items } = await content.list('pages', { limit: 100 });
		if (items.some((item) => item.slug === 'home')) return;

		const home = seed.content.pages.find((page) => page.id === 'home');
		if (!home) return;

		await content.create('pages', {
			content: home.data.content,
			slug: 'home',
			status: 'published',
			title: home.data.title,
		});
		ctx.log?.info?.('seeded home page from seed.json');
	} catch (error) {
		ctx.log?.error?.('failed to seed home page', {
			error: error instanceof Error ? error.message : String(error),
		});
	}
}

const definition: PluginDefinition = {
	admin: {
		portableTextBlocks: [
			{
				category: 'Sections',
				description: 'Split hero with headline, copy, CTA and a hero photo',
				fields: [
					{ action_id: 'eyebrow', label: 'Eyebrow badge', type: 'text_input' },
					{ action_id: 'headline', label: 'Headline', type: 'text_input' },
					{
						action_id: 'subheadline',
						label: 'Sub-copy',
						multiline: true,
						type: 'text_input',
					},
					{ action_id: 'ctaLabel', label: 'Button label', type: 'text_input' },
					{ action_id: 'ctaUrl', label: 'Button URL', type: 'text_input' },
					{
						action_id: 'phoneLabel',
						label: 'Phone link label',
						type: 'text_input',
					},
					{
						action_id: 'phoneNumber',
						label: 'Phone number',
						type: 'text_input',
					},
					{
						action_id: 'imageUrl',
						label: 'Hero photo URL (optional)',
						type: 'text_input',
					},
					{
						action_id: 'imageCaption',
						label: 'Hero photo placeholder caption',
						type: 'text_input',
					},
				],
				label: 'Hero',
				type: 'ezpz.hero',
			},

			{
				category: 'Sections',
				description: 'Dark band of short reassurance points',
				fields: [
					{
						action_id: 'items',
						fields: [
							{ action_id: 'text', label: 'Text', type: 'text_input' },
						],
						item_label: 'Point',
						label: 'Points',
						max_items: 4,
						min_items: 1,
						type: 'repeater',
					},
				],
				label: 'Trust strip',
				type: 'ezpz.trust',
			},

			{
				category: 'Sections',
				description: 'Grid of service cards',
				fields: [
					{ action_id: 'eyebrow', label: 'Eyebrow', type: 'text_input' },
					{ action_id: 'headline', label: 'Headline', type: 'text_input' },
					{
						action_id: 'services',
						fields: [
							{ action_id: 'title', label: 'Title', type: 'text_input' },
							{
								action_id: 'description',
								label: 'Description',
								multiline: true,
								type: 'text_input',
							},
							{
								action_id: 'imageUrl',
								label: 'Photo URL (optional)',
								type: 'text_input',
							},
						],
						item_label: 'Service',
						label: 'Services',
						max_items: 8,
						min_items: 1,
						type: 'repeater',
					},
				],
				label: 'Services',
				type: 'ezpz.services',
			},

			{
				category: 'Sections',
				description: 'Free-quote request form with a dark backdrop',
				fields: [
					{ action_id: 'headline', label: 'Headline', type: 'text_input' },
					{
						action_id: 'subheadline',
						label: 'Sub-copy',
						multiline: true,
						type: 'text_input',
					},
					{ action_id: 'areaLine', label: 'Coverage line', type: 'text_input' },
					{
						action_id: 'phoneNumber',
						label: 'Phone number',
						type: 'text_input',
					},
				],
				label: 'Quote form',
				type: 'ezpz.quote',
			},
		],
	},
	// Lets the install hook write the home page into the CMS.
	capabilities: ['content:read', 'content:write'],
	hooks: {
		'plugin:activate': { handler: ensureHomePage },
		'plugin:install': { handler: ensureHomePage },
	},
	id: 'ezpz',
	routes: {
		// Idempotent bootstrap: creates the home page in the CMS from seed.json if
		// it doesn't exist yet. Public + self-healing — it can only ever create the
		// one canonical home page. Hit it once after deploy (or it's harmless on
		// repeat). Belt-and-braces alongside the install/activate hooks.
		'ensure-home': {
			handler: async (ctx) => {
				await ensureHomePage({}, ctx);
				return { ok: true };
			},
			public: true,
		},
		quote: {
			// Public: the landing page form is submitted by anonymous visitors, so
			// this route opts out of the admin-session auth gate. All other plugin
			// routes stay admin-only by default.
			handler: async (ctx) => {
				if (ctx.request.method !== 'POST') {
					throw new Response('Method not allowed', { status: 405 });
				}

				// ctx.input is typed `unknown` on PluginDefinition, but the route's
				// `input` schema has already validated it against QuoteRequestSchema.
				const input = ctx.input as QuoteRequest;
				const record: StoredQuoteRequest = {
					...input,
					createdAt: new Date().toISOString(),
					status: 'new',
				};

				const id = crypto.randomUUID();
				await ctx.storage.quote_requests!.put(id, record);
				ctx.log?.info?.('quote request received', {
					id,
					service: record.service,
				});

				return { id, ok: true };
			},
			input: QuoteRequestSchema,
			public: true,
		},
	},
	storage: {
		quote_requests: {
			// Listing newest-first in the admin needs createdAt indexed; service
			// is indexed so submissions can be filtered by job type.
			indexes: ['createdAt', 'status', 'service'],
		},
	},
	version: '0.1.0',
};

/** Factory for the EZ.PZ Works plugin; referenced by the EmDash integration. */
export function createPlugin(): ResolvedPlugin<PluginStorageConfig> {
	return definePlugin(definition);
}

export default createPlugin;
