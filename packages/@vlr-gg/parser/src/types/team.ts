/**
 * Base team information scraped from VLR.gg
 */
export interface ParsedTeam {
	/**
	 * VLR.gg team ID
	 */
	id: number;
	/**
	 * URL to the team's logo image, if available
	 */
	logo: string | null;
	/**
	 * Team display name
	 */
	name: string;
	/**
	 * Absolute URL path to the team's VLR.gg page
	 */
	url: string | null;
}
