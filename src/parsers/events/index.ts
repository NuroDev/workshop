import type { Document } from 'domhandler';
import type { SelectEvent } from '~/db/zod';
import { getDatesFromCard } from '~/parsers/events/dates';
import { getIdFromCard } from '~/parsers/events/id';
import { getLogoFromCard } from '~/parsers/events/logo';
import { getPrizePoolFromCard } from '~/parsers/events/prize';
import { getRegionFromCard } from '~/parsers/events/region';
import { getStatusFromCard } from '~/parsers/events/status';
import type { EventTierIdMap } from '~/parsers/events/tier';
import { getTitleFromCard } from '~/parsers/events/title';
import { getUrlFromCard } from '~/parsers/events/url';
import { querySelectorAll } from '~/utils/dom';

export { RegionCodeEnum, RegionNameMap } from '~/parsers/events/region';
export { EventStatusEnum } from '~/parsers/events/status';
export {
	EventTierEnum,
	EventTierIdMap,
} from '~/parsers/events/tier';

// TODO(@nurodev): Add JSDoc comments
export async function parseEventsPage(
	tier: keyof typeof EventTierIdMap,
	html: Document,
): Promise<Array<SelectEvent>> {
	const events = new Array<SelectEvent>();
	const cards = querySelectorAll(html, 'a.wf-card');
	for (const card of cards) {
		const id = getIdFromCard(card);
		const region = getRegionFromCard(card);

		// TODO(@nurodev): Improve error handling
		const { dateEnd, dateStart } = await getDatesFromCard(id).catch((err) => {
			console.error(`Error fetching dates for event ID ${id}:`, err);
			return { dateEnd: null, dateStart: null };
		});

		events.push({
			dateEnd,
			dateStart,
			id,
			logo: getLogoFromCard(card),
			prize: getPrizePoolFromCard(card),
			regionCode: region.code,
			regionName: region.name,
			status: getStatusFromCard(card),
			tier,
			title: getTitleFromCard(card),
			url: getUrlFromCard(card),
		});
	}

	return events;
}
