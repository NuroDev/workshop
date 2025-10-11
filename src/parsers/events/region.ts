import type { Element } from 'domhandler';
import { z } from 'zod';

import type { SelectEvent } from '~/db/zod';
import { querySelector } from '~/utils/dom';

export const RegionCodeEnum = z.enum([
	'ar',
	'au',
	'br',
	'ca',
	'ch',
	'cn',
	'co',
	'de',
	'dk',
	'es',
	'eu',
	'fr',
	'id',
	'in',
	'is',
	'it',
	'jp',
	'kg',
	'kr',
	'mx',
	'my',
	'nl',
	'no',
	'ph',
	'ru',
	'sa',
	'se',
	'sg',
	'th',
	'tr',
	'tw',
	'uk',
	'un',
	'us',
	'vn',
]);

export const RegionNameMap = {
	ar: 'Argentina',
	au: 'Australia',
	br: 'Brazil',
	ca: 'Canada',
	ch: 'Switzerland',
	cn: 'China',
	co: 'Colombia',
	de: 'Germany',
	dk: 'Denmark',
	es: 'Spain',
	eu: 'Europe',
	fr: 'France',
	id: 'Indonesia',
	in: 'India',
	is: 'Iceland',
	it: 'Italy',
	jp: 'Japan',
	kg: 'Kyrgyzstan',
	kr: 'South Korea',
	mx: 'Mexico',
	my: 'Malaysia',
	nl: 'Netherlands',
	no: 'Norway',
	ph: 'Philippines',
	ru: 'Russia',
	sa: 'Saudi Arabia',
	se: 'Sweden',
	sg: 'Singapore',
	th: 'Thailand',
	tr: 'Turkey',
	tw: 'Taiwan',
	uk: 'United Kingdom',
	un: 'United Nations',
	us: 'United States',
	vn: 'Vietnam',
} satisfies Record<z.infer<typeof RegionCodeEnum>, string>;

// TODO(@nurodev): Add JSDoc comments
export function getRegionFromCard(el: Element): {
	code: SelectEvent['regionCode'];
	name: SelectEvent['regionName'];
} {
	const regionElement = querySelector(el, '.event-item-inner div .mod-location i');

	if (!regionElement?.attribs?.class) throw new Error('No region code found in card');

	const classes = regionElement.attribs.class.split(' ');
	const modClass = classes.find((cls) => cls.startsWith('mod-'));
	if (!modClass) throw new Error('No region code found in card');

	const rawRegionCode = modClass.replace('mod-', '');
	const parsedRegionCode = RegionCodeEnum.safeParse(rawRegionCode);
	if (!parsedRegionCode.success)
		throw new Error(`Invalid region code: ${rawRegionCode}`);

	const regionCode = parsedRegionCode.data;

	return {
		code: regionCode,
		name: RegionNameMap[regionCode] || null,
	};
}
