import { parseCompletedEvents, parseUpcomingEvents } from './events';
import { parseLiveMatches, parseMatchResults, parseUpcomingMatches } from './matches';
import { parseNews } from './news';
import { parseRankings } from './rankings';
import { parseStats } from './stats';

export const parser = {
	events: {
		completed: parseCompletedEvents,
		upcoming: parseUpcomingEvents,
	},
	matches: {
		live: parseLiveMatches,
		results: parseMatchResults,
		upcoming: parseUpcomingMatches,
	},
	news: parseNews,
	rankings: parseRankings,
	stats: parseStats,
};
