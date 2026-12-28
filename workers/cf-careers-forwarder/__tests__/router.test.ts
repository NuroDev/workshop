import { afterEach, describe, it, vi } from 'vite-plus/test';

import { sendInteraction, sendRequest, sign } from '#/tests/helpers/interaction.ts';

const PING = JSON.stringify({
	type: 1,
});
const FIELDS = [
	{
		inline: true,
		name: 'Department',
		value: 'Legal, Policy, Trust & Safety',
	},
	{
		inline: true,
		name: 'Office',
		value: 'London, United Kingdom',
	},
];
const URL = 'https://boards.greenhouse.io/cloudflare/jobs/8472724';

function click(customId: string): string {
	return JSON.stringify({
		data: {
			component_type: 2,
			custom_id: customId,
		},
		message: {
			embeds: [
				{
					color: 0xf6821f,
					fields: FIELDS,
					footer: {
						text: 'Cloudflare Careers · Trust & Safety · London',
					},
					title: 'Senior Manager UK Public Policy',
					type: 'rich',
					url: URL,
				},
			],
		},
		type: 3,
	});
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('a signed interaction', () => {
	it('that is a PING is answered with a PONG', async ({ expect }) => {
		const response = await sendInteraction(PING);
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toEqual({
			type: 1,
		});
	});

	it('that ignores a role greys its message out and drops the buttons', async ({
		expect,
	}) => {
		const response = await sendInteraction(click('ignore:8472724'));
		expect(response.status).toBe(200);

		const json = await response.json();
		expect(json).toEqual({
			data: {
				components: [],
				embeds: [
					{
						color: 0x4f545c,
						fields: FIELDS,
						footer: {
							text: 'Ignored',
						},
						title: '🚫 Senior Manager UK Public Policy',
						url: URL,
					},
				],
			},
			type: 7,
		});
	});

	it.for([
		{
			body: '{"type":1',
			name: 'malformed JSON',
		},
		{
			body: '{"type":2}',
			name: 'an unknown type',
		},
		{
			body: click('apply:8472724'),
			name: 'a button that is not ours',
		},
	])('that is $name is a 400', async ({ body }, { expect }) => {
		const warned = vi.spyOn(console, 'warn').mockReturnValue();

		const response = await sendInteraction(body);
		expect(response.status).toBe(400);

		const json = await response.json();
		expect(json).toEqual({
			error: 'Unsupported interaction',
		});
		expect(warned).toHaveBeenCalledExactlyOnceWith({
			category: 'cf-careers-forwarder.router',
			error: expect.objectContaining({
				message: expect.any(String),
			}),
			message: 'Unsupported interaction',
		});
	});
});

describe('an interaction that Discord did not sign', () => {
	it.for([
		{
			name: 'no signature headers',
			send: async () => sendRequest(PING),
		},
		{
			name: 'a signature that is not hex',
			send: async () => sendInteraction(PING, 'not hex'),
		},
		{
			name: 'a signature that is too short',
			send: async () => sendInteraction(PING, '00'),
		},
		{
			name: 'a wrong signature',
			send: async () => sendInteraction(PING, '00'.repeat(64)),
		},
		{
			name: 'a body that changed after it was signed',
			send: async () => sendInteraction('{"type": 1}', await sign(PING)),
		},
	])('with $name is a 401', async ({ send }, { expect }) => {
		const response = await send();
		expect(response.status).toBe(401);

		const json = await response.json();
		expect(json).toEqual({
			error: 'Invalid request signature',
		});
	});
});
