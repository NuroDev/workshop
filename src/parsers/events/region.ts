import type { Element } from 'domhandler';

import type { SelectEvent } from '~/db/zod';
import { RegionCodeEnum, RegionNameMap } from '~/parsers/shared/region';
import { querySelector } from '~/utils/dom';

// TODO(@nurodev): Add JSDoc comments
export function getEventRegionFromCard(el: Element): {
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
