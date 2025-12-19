/**
 * TODO(@nurodev): Replace this with an import from the `waid` package once it's published.
 */

export type WaidResponse<T, E = unknown> =
	| { data: T; error: null }
	| { data: null; error: E };

export interface WaidData {
	spotify: {
		album: string;
		artist: string;
		artwork: {
			url: string;
		};
		sync_id: string;
	} | null;
	status: {
		code: 'online' | 'offline' | 'idle' | 'dnd';
		message: string;
	};
	vscode: {
		file: string | null;
		logo: {
			url: string;
		};
		workspace: string | null;
	} | null;
}
