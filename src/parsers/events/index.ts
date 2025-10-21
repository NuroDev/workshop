import type { Document } from 'domhandler';
import type { SelectEvent } from '~/db/zod';
import { logger } from '~/logger';
import { getEventDatesFromCard } from '~/parsers/events/dates';
import { getEventLogoFromCard } from '~/parsers/events/logo';
import { getEventPrizePoolFromCard } from '~/parsers/events/prize';
import { getEventRegionFromCard } from '~/parsers/events/region';
import { getEventStatusFromCard } from '~/parsers/events/status';
import type { EventTierIdMap } from '~/parsers/events/tier';
import { getEventTitleFromCard } from '~/parsers/events/title';
import { getIdFromCard } from '~/parsers/shared/id';
import { getUrlFromCard } from '~/parsers/shared/url';
import { querySelectorAll } from '~/utils/dom';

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
		const region = getEventRegionFromCard(card);

		// TODO(@nurodev): Improve error handling
		const { dateEnd, dateStart } = await getEventDatesFromCard(id).catch((err) => {
			logger.parsers.events.error(`Error fetching dates for event ID ${id}:`, err);
			return { dateEnd: null, dateStart: null };
		});

		events.push({
			dateEnd,
			dateStart,
			id,
			logo: getEventLogoFromCard(card),
			prize: getEventPrizePoolFromCard(card),
			regionCode: region.code,
			regionName: region.name,
			status: getEventStatusFromCard(card),
			tier,
			title: getEventTitleFromCard(card),
			url: getUrlFromCard(card),
		});
	}

	return events;
}
