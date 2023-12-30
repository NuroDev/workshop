import { getCollection } from 'astro:content';

import type { APIRoute } from 'astro';

export const prerender = true;

export async function getStaticPaths() {
	const referrals = await getCollection('referrals');

	return referrals.map((props) => ({
		params: { slug: props.data.slug },
		props,
	}));
}

export const GET: APIRoute<{ slug: string }> = async (context) => {
	const { slug } = context.params;
	if (!slug) return new Response(null, { status: 404 });

	const referrals = await getCollection('referrals');
	const selectedReferral = referrals.find((referral) => referral.data.slug === slug);
	if (!selectedReferral) return new Response(null, { status: 404 });

	return Response.redirect(selectedReferral.data.url);
};
