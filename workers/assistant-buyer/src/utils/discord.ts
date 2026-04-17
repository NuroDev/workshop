import type { AdapterError, StockSnapshot } from '~/adapters/types';
import type { Product } from '~/db/schema';

interface DiscordEmbedField {
	inline?: boolean;
	name: string;
	value: string;
}

interface DiscordEmbed {
	author?: { name: string; url?: string };
	color?: number;
	description?: string;
	fields?: Array<DiscordEmbedField>;
	footer?: { text: string };
	timestamp?: string;
	title?: string;
	url?: string;
}

const COLOR_IN_STOCK = 0x1a7a3a;
const COLOR_OUT_OF_STOCK = 0x888888;
const COLOR_SUCCESS = 0x0077ff;
const COLOR_WARN = 0xf59e0b;
const COLOR_ERROR = 0xdc2626;

function priceFormatted(cents?: number): string | undefined {
	if (cents === undefined) return undefined;
	return `$${(cents / 100).toFixed(2)}`;
}

export function buildStockFoundEmbed(
	product: Product,
	snapshot: StockSnapshot,
): DiscordEmbed {
	const price = priceFormatted(snapshot.priceCents);
	return {
		author: { name: `${product.site} · ${product.mode}` },
		color: COLOR_IN_STOCK,
		fields: price ? [{ inline: true, name: 'Price', value: price }] : undefined,
		footer: { text: 'In stock' },
		timestamp: new Date(snapshot.observedAt).toISOString(),
		title: snapshot.title ?? product.title ?? product.url,
		url: product.url,
	};
}

export function buildStockLostEmbed(product: Product): DiscordEmbed {
	return {
		color: COLOR_OUT_OF_STOCK,
		footer: { text: 'Out of stock' },
		timestamp: new Date().toISOString(),
		title: product.title ?? product.url,
		url: product.url,
	};
}

export function buildCheckoutSuccessEmbed(
	product: Product,
	priceCents: number | undefined,
	orderRef: string,
	durationMs: number,
): DiscordEmbed {
	return {
		color: COLOR_SUCCESS,
		fields: [
			{ inline: true, name: 'Order', value: orderRef },
			{ inline: true, name: 'Latency', value: `${durationMs} ms` },
			...(priceCents !== undefined
				? [
						{
							inline: true,
							name: 'Price',
							value: priceFormatted(priceCents) ?? '-',
						},
					]
				: []),
		],
		footer: { text: 'Checkout complete' },
		timestamp: new Date().toISOString(),
		title: `Ordered: ${product.title ?? product.url}`,
		url: product.url,
	};
}

export function buildCheckoutFailEmbed(
	product: Product,
	message: string,
	step: string,
): DiscordEmbed {
	return {
		color: COLOR_ERROR,
		description: message,
		fields: [{ inline: true, name: 'Step', value: step }],
		footer: { text: 'Checkout failed' },
		timestamp: new Date().toISOString(),
		title: `Failed: ${product.title ?? product.url}`,
		url: product.url,
	};
}

export function buildAdapterErrorEmbed(
	product: Product,
	err: AdapterError,
): DiscordEmbed {
	return {
		color: err._tag === 'QueuedError' ? COLOR_WARN : COLOR_ERROR,
		description: err.message,
		fields: [{ inline: true, name: 'Kind', value: err._tag }],
		footer: { text: 'Adapter error' },
		timestamp: new Date().toISOString(),
		title: product.title ?? product.url,
		url: product.url,
	};
}

export async function sendDiscordEmbed(
	webhookUrl: string,
	embed: DiscordEmbed,
): Promise<void> {
	if (!webhookUrl) return;
	try {
		const response = await fetch(webhookUrl, {
			body: JSON.stringify({ embeds: [embed] }),
			headers: { 'Content-Type': 'application/json' },
			method: 'POST',
		});
		if (!response.ok)
			console.error(
				`Discord webhook failed: ${response.status} ${response.statusText}`,
			);
	} catch (err) {
		console.error('Discord webhook threw', err);
	}
}
