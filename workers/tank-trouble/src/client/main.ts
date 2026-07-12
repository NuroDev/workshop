import { trackInput } from '~/client/input';
import { connect } from '~/client/net';
import { createRenderer } from '~/client/render';
import type { CreateRoomResponse, Player, ServerMessage } from '~/shared/protocol';

import './style.css';

const NAME_STORAGE_KEY = 'tank-trouble:name';
const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{5}$/;

const homeScreen = document.querySelector<HTMLElement>('#home-screen');
const gameScreen = document.querySelector<HTMLElement>('#game-screen');
const nameInput = document.querySelector<HTMLInputElement>('#name-input');
const createButton = document.querySelector<HTMLButtonElement>('#create-button');
const joinForm = document.querySelector<HTMLFormElement>('#join-form');
const codeInput = document.querySelector<HTMLInputElement>('#code-input');
const homeError = document.querySelector<HTMLElement>('#home-error');
const roomCodeBadge = document.querySelector<HTMLElement>('#room-code-badge');
const scoreboard = document.querySelector<HTMLElement>('#scoreboard');
const statusBanner = document.querySelector<HTMLElement>('#status-banner');
const rejoinButton = document.querySelector<HTMLButtonElement>('#rejoin-button');
const arena = document.querySelector<HTMLCanvasElement>('#arena');

if (
	!homeScreen ||
	!gameScreen ||
	!nameInput ||
	!createButton ||
	!joinForm ||
	!codeInput ||
	!homeError ||
	!roomCodeBadge ||
	!scoreboard ||
	!statusBanner ||
	!rejoinButton ||
	!arena
) {
	throw new Error('tank-trouble: expected DOM elements are missing');
}

nameInput.value = window.localStorage.getItem(NAME_STORAGE_KEY) ?? '';

let players: Array<Player> = [];

function renderScoreboard(): void {
	scoreboard.replaceChildren();
	for (const player of players) {
		const entry = document.createElement('div');
		entry.className = 'scoreboard-entry';

		const swatch = document.createElement('span');
		swatch.className = 'scoreboard-swatch';
		swatch.style.background = player.color;

		const label = document.createElement('span');
		label.textContent = `${player.name}: ${player.score}`;

		entry.append(swatch, label);
		scoreboard.append(entry);
	}
}

function setStatus(message: string): void {
	statusBanner.textContent = message;
}

function readName(): string | null {
	const name = nameInput.value.trim();
	if (name.length < 1 || name.length > 16) {
		homeError.textContent = 'Enter a name between 1 and 16 characters.';
		return null;
	}
	window.localStorage.setItem(NAME_STORAGE_KEY, name);
	return name;
}

function showGameScreen(code: string): void {
	homeScreen.classList.add('hidden');
	gameScreen.classList.remove('hidden');
	roomCodeBadge.textContent = code;
	window.history.replaceState(null, '', `/?room=${code}`);
}

function joinRoom(code: string, name: string): void {
	homeError.textContent = '';
	rejoinButton.classList.add('hidden');

	const renderer = createRenderer(arena);
	const stopInput = trackInput((input) => connection.sendInput(input));

	let selfId: string | null = null;

	function handleMessage(message: ServerMessage): void {
		switch (message.type) {
			case 'welcome': {
				selfId = message.playerId;
				players = message.room.players;
				renderer.setPlayers(players);
				renderer.setMaze(message.room.maze);
				renderScoreboard();
				setStatus(
					message.room.phase === 'lobby'
						? 'Waiting for another player…'
						: 'Spectating…',
				);
				break;
			}
			case 'player-joined': {
				players = [...players, message.player];
				renderer.setPlayers(players);
				renderScoreboard();
				break;
			}
			case 'player-left': {
				players = players.filter((player) => player.id !== message.playerId);
				renderer.setPlayers(players);
				renderScoreboard();
				break;
			}
			case 'round-start': {
				renderer.setMaze(message.maze);
				renderer.pushSnapshot(message.tanks, []);
				setStatus('Get ready…');
				break;
			}
			case 'state': {
				renderer.pushSnapshot(message.tanks, message.bullets);
				setStatus('');
				break;
			}
			case 'round-end': {
				players = message.scores;
				renderer.setPlayers(players);
				renderScoreboard();
				if (!message.winnerId) {
					setStatus('Draw!');
				} else {
					const winner = players.find(
						(player) => player.id === message.winnerId,
					);
					const label = winner?.name ?? 'Someone';
					setStatus(
						message.winnerId === selfId
							? 'You win the round!'
							: `${label} wins the round!`,
					);
				}
				break;
			}
			case 'error': {
				setStatus(message.message);
				break;
			}
			case 'pong':
				break;
		}
	}

	const connection = connect(code, name, {
		onClose: () => {
			renderer.stop();
			setStatus('Disconnected.');
			rejoinButton.classList.remove('hidden');
		},
		onMessage: handleMessage,
		onOpen: () => {
			showGameScreen(code);
			renderer.start();
			setStatus('Connecting…');
		},
	});

	rejoinButton.addEventListener(
		'click',
		() => {
			stopInput();
			joinRoom(code, name);
		},
		{ once: true },
	);
}

createButton.addEventListener('click', () => {
	void (async () => {
		const name = readName();
		if (!name) return;

		const response = await fetch('/api/rooms', { method: 'POST' });
		if (!response.ok) {
			homeError.textContent = 'Could not create a room. Try again.';
			return;
		}

		const body = (await response.json()) as CreateRoomResponse;
		joinRoom(body.code, name);
	})();
});

joinForm.addEventListener('submit', (event) => {
	event.preventDefault();

	const name = readName();
	if (!name) return;

	const code = codeInput.value.trim().toUpperCase();
	if (!ROOM_CODE_PATTERN.test(code)) {
		homeError.textContent = 'Enter a valid 5-character room code.';
		return;
	}

	joinRoom(code, name);
});

const prefillCode = new URLSearchParams(window.location.search).get('room');
if (prefillCode && ROOM_CODE_PATTERN.test(prefillCode)) {
	codeInput.value = prefillCode;
}
