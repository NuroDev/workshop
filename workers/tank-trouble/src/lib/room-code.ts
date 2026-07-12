/**
 * Character set backing `RoomCodeSchema`: uppercase letters and digits with
 * the ambiguous glyphs `I` and `O` excluded.
 */
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const ROOM_CODE_LENGTH = 5;

/**
 * Generates a random 5-character room code matching `RoomCodeSchema`.
 *
 * @returns A room code, e.g. `"K3TZQ"`.
 */
export function generateRoomCode(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(ROOM_CODE_LENGTH));

	let code = '';
	for (const byte of bytes) {
		code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length];
	}

	return code;
}
