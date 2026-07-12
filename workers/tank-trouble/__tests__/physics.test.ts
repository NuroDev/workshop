import { describe, expect, it } from 'vitest';

import {
	BULLET_RADIUS,
	BULLET_SPEED,
	BULLET_TTL_MS,
	COUNTDOWN_MS,
	MAX_LIVE_BULLETS,
	ROUND_MAX_MS,
	TANK_MOVE_SPEED,
	TANK_RADIUS,
	TANK_ROT_SPEED,
	TICK_MS,
} from '../src/game/constants';
import type { WallRect } from '../src/game/maze';
import { stepGame } from '../src/game/physics';
import { createRoundState } from '../src/game/state';
import type { BulletEntity, GameEvent, RoundState, TankEntity } from '../src/game/state';
import type { Maze, PlayerInput } from '../src/shared/protocol';

const DUMMY_MAZE: Maze = {
	cols: 1,
	hWalls: [[1], [1]],
	rows: 1,
	seed: 0,
	vWalls: [[1, 1]],
};

const NO_INPUT: PlayerInput = {
	fire: false,
	forward: false,
	left: false,
	reverse: false,
	right: false,
};

function makeInput(partial: Partial<PlayerInput>): PlayerInput {
	return { ...NO_INPUT, ...partial };
}

function makeTank(partial: Partial<TankEntity> & { id: string }): TankEntity {
	return {
		alive: true,
		heading: 0,
		wasFiring: false,
		x: 100,
		y: 100,
		...partial,
	};
}

function makeState(
	tanks: Array<TankEntity>,
	overrides: Partial<RoundState> = {},
): RoundState {
	const record: Record<string, TankEntity> = {};
	for (const tank of tanks) record[tank.id] = tank;
	return {
		bullets: [],
		maze: DUMMY_MAZE,
		nextBulletId: 0,
		phase: 'playing',
		phaseTicks: 0,
		tanks: record,
		tick: 0,
		...overrides,
	};
}

describe('stepGame — tank movement', () => {
	it('drives a tank forward along its heading', () => {
		const tank = makeTank({ heading: 0, id: 'p1', x: 100, y: 100 });
		const state = makeState([tank]);
		stepGame(state, new Map([['p1', makeInput({ forward: true })]]), []);
		const dt = TICK_MS / 1000;
		expect(state.tanks.p1?.x).toBeCloseTo(100 + TANK_MOVE_SPEED * dt, 5);
		expect(state.tanks.p1?.y).toBeCloseTo(100, 5);
	});

	it('drives a tank in reverse (opposite its heading)', () => {
		const tank = makeTank({ heading: 0, id: 'p1', x: 100, y: 100 });
		const state = makeState([tank]);
		stepGame(state, new Map([['p1', makeInput({ reverse: true })]]), []);
		expect(state.tanks.p1?.x).toBeLessThan(100);
	});

	it('rotates the heading at TANK_ROT_SPEED', () => {
		const tank = makeTank({ heading: 0, id: 'p1' });
		const state = makeState([tank]);
		stepGame(state, new Map([['p1', makeInput({ right: true })]]), []);
		const dt = TICK_MS / 1000;
		expect(state.tanks.p1?.heading).toBeCloseTo(TANK_ROT_SPEED * dt, 5);

		const tank2 = makeTank({ heading: 0, id: 'p2' });
		const state2 = makeState([tank2]);
		stepGame(state2, new Map([['p2', makeInput({ left: true })]]), []);
		expect(state2.tanks.p2?.heading).toBeCloseTo(-TANK_ROT_SPEED * dt, 5);
	});

	it('cannot drive through a wall: position is clamped and it slides along it', () => {
		const tank = makeTank({ heading: 0, id: 'p1', x: 100, y: 100 });
		const state = makeState([tank]);
		// Tall vertical wall just ahead of the tank on the +x axis.
		const wall: WallRect = { h: 400, w: 6, x: 130, y: -100 };
		const input = new Map([['p1', makeInput({ forward: true })]]);
		for (let i = 0; i < 40; i++) stepGame(state, input, [wall]);
		// Wall's left face at x=130; tank centre can't cross wall.x - TANK_RADIUS.
		expect(state.tanks.p1?.x).toBeLessThanOrEqual(130 - 14 + 0.001);
		expect(state.tanks.p1?.x).toBeGreaterThan(100); // did make forward progress
		expect(state.tanks.p1?.y).toBeCloseTo(100, 5); // slid, didn't teleport
	});
});

describe('stepGame — firing', () => {
	it('spawns exactly one bullet on a rising edge and none while held', () => {
		const tank = makeTank({ id: 'p1' });
		const state = makeState([tank]);
		const firing = new Map([['p1', makeInput({ fire: true })]]);

		stepGame(state, firing, []);
		expect(state.bullets).toHaveLength(1);

		// Holding fire across subsequent ticks must not spawn more.
		stepGame(state, firing, []);
		stepGame(state, firing, []);
		expect(state.bullets).toHaveLength(1);
	});

	it('spawns a second bullet only after fire is released and pressed again', () => {
		const tank = makeTank({ id: 'p1' });
		const state = makeState([tank]);
		stepGame(state, new Map([['p1', makeInput({ fire: true })]]), []);
		stepGame(state, new Map([['p1', makeInput({ fire: false })]]), []);
		stepGame(state, new Map([['p1', makeInput({ fire: true })]]), []);
		expect(state.bullets).toHaveLength(2);
	});

	it('never exceeds MAX_LIVE_BULLETS, and a slot frees after expiry', () => {
		const tank = makeTank({ id: 'p1' });
		const state = makeState([tank]);
		// Toggle fire off/on to trigger rising edges; no walls so nothing dies.
		for (let i = 0; i < MAX_LIVE_BULLETS * 2 + 4; i++) {
			const fire = i % 2 === 0;
			stepGame(state, new Map([['p1', makeInput({ fire })]]), []);
		}
		expect(state.bullets).toHaveLength(MAX_LIVE_BULLETS);

		// Let every live bullet expire.
		const ttlTicks = Math.round(BULLET_TTL_MS / TICK_MS);
		for (let i = 0; i < ttlTicks + 1; i++) {
			stepGame(state, new Map([['p1', NO_INPUT]]), []);
		}
		expect(state.bullets).toHaveLength(0);

		// A fresh rising edge now spawns again.
		stepGame(state, new Map([['p1', makeInput({ fire: true })]]), []);
		expect(state.bullets).toHaveLength(1);
	});
});

describe('stepGame — bullets', () => {
	it('reflects off a vertical wall (vx flips sign)', () => {
		const bullet: BulletEntity = {
			id: 'b0',
			ownerId: 'p1',
			ttlTicks: 100,
			vx: BULLET_SPEED,
			vy: 0,
			x: 100,
			y: 100,
		};
		const state = makeState([], { bullets: [bullet] });
		const wall: WallRect = { h: 200, w: 6, x: 130, y: 0 };
		for (let i = 0; i < 8; i++) stepGame(state, new Map(), [wall]);
		expect(state.bullets[0]?.vx).toBeLessThan(0);
	});

	it('reflects off a horizontal wall (vy flips sign)', () => {
		const bullet: BulletEntity = {
			id: 'b0',
			ownerId: 'p1',
			ttlTicks: 100,
			vx: 0,
			vy: BULLET_SPEED,
			x: 100,
			y: 100,
		};
		const state = makeState([], { bullets: [bullet] });
		const wall: WallRect = { h: 6, w: 200, x: 0, y: 130 };
		for (let i = 0; i < 8; i++) stepGame(state, new Map(), [wall]);
		expect(state.bullets[0]?.vy).toBeLessThan(0);
	});

	it('expires a bullet after BULLET_TTL_MS / TICK_MS ticks', () => {
		const ttlTicks = Math.round(BULLET_TTL_MS / TICK_MS);
		const bullet: BulletEntity = {
			id: 'b0',
			ownerId: 'p1',
			ttlTicks,
			vx: 0,
			vy: 0,
			x: 100,
			y: 100,
		};
		const state = makeState([], { bullets: [bullet] });
		for (let i = 0; i < ttlTicks - 1; i++) stepGame(state, new Map(), []);
		expect(state.bullets).toHaveLength(1); // still alive one tick before TTL
		stepGame(state, new Map(), []);
		expect(state.bullets).toHaveLength(0);
	});
});

describe('stepGame — kills', () => {
	it('kills a tank the bullet touches and consumes the bullet', () => {
		const shooter = makeTank({ id: 'p1', x: 0, y: 0 });
		const victim = makeTank({ id: 'p2', x: 200, y: 200 });
		const bullet: BulletEntity = {
			id: 'b0',
			ownerId: 'p1',
			ttlTicks: 100,
			vx: 0,
			vy: 0,
			x: 200,
			y: 200,
		};
		const state = makeState([shooter, victim], { bullets: [bullet] });
		const events = stepGame(state, new Map(), []);
		expect(state.tanks.p2?.alive).toBe(false);
		expect(state.bullets).toHaveLength(0);
		expect(events).toContainEqual({
			bulletId: 'b0',
			tankId: 'p2',
			type: 'tank-killed',
		});
	});

	it('a tank can be killed by its own bullet', () => {
		const shooter = makeTank({ id: 'p1', x: 50, y: 50 });
		const ownBullet: BulletEntity = {
			id: 'b0',
			ownerId: 'p1',
			ttlTicks: 100,
			vx: 0,
			vy: 0,
			x: 50,
			y: 50,
		};
		const state = makeState([shooter], { bullets: [ownBullet] });
		stepGame(state, new Map(), []);
		expect(state.tanks.p1?.alive).toBe(false);
		expect(state.bullets).toHaveLength(0);
	});

	it('ignores input from dead tanks (no movement, no firing)', () => {
		const dead = makeTank({ alive: false, id: 'p1', x: 100, y: 100 });
		const state = makeState([dead]);
		stepGame(state, new Map([['p1', makeInput({ fire: true, forward: true })]]), []);
		expect(state.tanks.p1?.x).toBe(100);
		expect(state.bullets).toHaveLength(0);
	});
});

describe('stepGame — round end', () => {
	it('ends the round with the survivor as winner when 1 of 2 tanks remains', () => {
		const survivor = makeTank({ id: 'p1', x: 0, y: 0 });
		const victim = makeTank({ id: 'p2', x: 200, y: 200 });
		const bullet: BulletEntity = {
			id: 'b0',
			ownerId: 'p1',
			ttlTicks: 100,
			vx: 0,
			vy: 0,
			x: 200,
			y: 200,
		};
		const state = makeState([survivor, victim], { bullets: [bullet] });
		const events = stepGame(state, new Map(), []);
		expect(events).toContainEqual({ type: 'round-ended', winnerId: 'p1' });
		expect(state.phase).toBe('round-end');
	});

	it('yields winnerId null on a same-tick double kill (draw)', () => {
		const a = makeTank({ id: 'p1', x: 0, y: 0 });
		const b = makeTank({ id: 'p2', x: 200, y: 200 });
		const bulletHittingB: BulletEntity = {
			id: 'b0',
			ownerId: 'p1',
			ttlTicks: 100,
			vx: 0,
			vy: 0,
			x: 200,
			y: 200,
		};
		const bulletHittingA: BulletEntity = {
			id: 'b1',
			ownerId: 'p2',
			ttlTicks: 100,
			vx: 0,
			vy: 0,
			x: 0,
			y: 0,
		};
		const state = makeState([a, b], {
			bullets: [bulletHittingB, bulletHittingA],
		});
		const events = stepGame(state, new Map(), []);
		expect(events).toContainEqual({ type: 'round-ended', winnerId: null });
	});

	it('does not end a round that started with only 1 tank', () => {
		const solo = makeTank({ id: 'p1', x: 50, y: 50 });
		const bullet: BulletEntity = {
			id: 'b0',
			ownerId: 'p1',
			ttlTicks: 100,
			vx: 0,
			vy: 0,
			x: 50,
			y: 50,
		};
		const state = makeState([solo], { bullets: [bullet] });
		const events = stepGame(state, new Map(), []);
		expect(state.tanks.p1?.alive).toBe(false);
		expect(events.some((e) => e.type === 'round-ended')).toBe(false);
		expect(state.phase).toBe('playing');
	});
});

describe('stepGame — round time cap', () => {
	it('force-draws a stalemate once the round tick budget is exhausted', () => {
		const a = makeTank({ id: 'p1', x: 100, y: 100 });
		const b = makeTank({ id: 'p2', x: 400, y: 100 });
		const state = makeState([a, b]);
		const maxTicks = Math.round(ROUND_MAX_MS / TICK_MS);

		let events: Array<GameEvent> = [];
		for (let i = 0; i <= maxTicks; i++) {
			events = stepGame(state, new Map(), []);
			if (events.some((event) => event.type === 'round-ended')) break;
		}

		expect(events).toContainEqual({ type: 'round-ended', winnerId: null });
		expect(state.phase).toBe('round-end');
		expect(state.tanks.p1?.alive).toBe(true);
		expect(state.tanks.p2?.alive).toBe(true);
	});

	it('does not force-draw before the budget runs out', () => {
		const a = makeTank({ id: 'p1', x: 100, y: 100 });
		const b = makeTank({ id: 'p2', x: 400, y: 100 });
		const state = makeState([a, b], { tick: Math.round(ROUND_MAX_MS / TICK_MS) - 2 });
		const events = stepGame(state, new Map(), []);
		expect(events.some((event) => event.type === 'round-ended')).toBe(false);
		expect(state.phase).toBe('playing');
	});
});

describe('stepGame — tank-vs-tank collision', () => {
	it('separates overlapping tanks so they cannot occupy the same space', () => {
		const a = makeTank({ id: 'p1', x: 100, y: 100 });
		const b = makeTank({ id: 'p2', x: 110, y: 100 });
		const state = makeState([a, b]);
		stepGame(state, new Map(), []);
		const dx = (state.tanks.p2?.x ?? 0) - (state.tanks.p1?.x ?? 0);
		const dy = (state.tanks.p2?.y ?? 0) - (state.tanks.p1?.y ?? 0);
		expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(TANK_RADIUS * 2 - 0.001);
	});

	it('blocks a tank from driving through another tank', () => {
		const mover = makeTank({ heading: 0, id: 'p1', x: 100, y: 100 });
		const blocker = makeTank({ id: 'p2', x: 160, y: 100 });
		const state = makeState([mover, blocker]);
		const input = new Map([['p1', makeInput({ forward: true })]]);

		for (let i = 0; i < 40; i++) {
			stepGame(state, input, []);
			const gap = (state.tanks.p2?.x ?? 0) - (state.tanks.p1?.x ?? 0);
			expect(gap).toBeGreaterThanOrEqual(TANK_RADIUS * 2 - 0.001);
		}
		// The mover shoves the blocker along but never passes through it.
		expect(state.tanks.p1?.x ?? 0).toBeLessThan(state.tanks.p2?.x ?? 0);
	});

	it('dead tanks do not block the living', () => {
		const mover = makeTank({ heading: 0, id: 'p1', x: 100, y: 100 });
		const corpse = makeTank({ alive: false, id: 'p2', x: 130, y: 100 });
		// A second living tank far off the path keeps the round from ending.
		const bystander = makeTank({ id: 'p3', x: 400, y: 400 });
		const state = makeState([mover, corpse, bystander]);
		const input = new Map([['p1', makeInput({ forward: true })]]);
		for (let i = 0; i < 20; i++) stepGame(state, input, []);
		expect(state.tanks.p1?.x ?? 0).toBeGreaterThan(130);
	});
});

describe('stepGame — point-blank firing', () => {
	it('a shell fired into an adjacent wall ricochets back instead of escaping', () => {
		// West boundary wall; shooter pressed against it, facing into it.
		const wall: WallRect = { h: 448, w: 6, x: -3, y: 0 };
		const shooter = makeTank({
			heading: Math.PI,
			id: 'p1',
			x: 3 + TANK_RADIUS,
			y: 100,
		});
		const state = makeState([shooter]);
		const input = new Map([['p1', makeInput({ fire: true })]]);

		const events: Array<GameEvent> = [];
		for (let i = 0; i < 5; i++) {
			events.push(...stepGame(state, input, [wall]));
			for (const bullet of state.bullets) {
				// Never past the wall's outer face — the shell must stay in the maze.
				expect(bullet.x).toBeGreaterThan(-3 - BULLET_RADIUS);
			}
		}

		expect(events).toContainEqual({
			bulletId: 'b0',
			tankId: 'p1',
			type: 'tank-killed',
		});
		expect(state.bullets).toHaveLength(0);
	});
});

describe('stepGame — heading normalization', () => {
	it('keeps heading within [-PI, PI] under sustained rotation', () => {
		const right = makeTank({ heading: 0, id: 'p1' });
		const rightState = makeState([right]);
		const rightInput = new Map([['p1', makeInput({ right: true })]]);
		for (let i = 0; i < 200; i++) {
			stepGame(rightState, rightInput, []);
			expect(rightState.tanks.p1?.heading).toBeGreaterThanOrEqual(-Math.PI);
			expect(rightState.tanks.p1?.heading).toBeLessThanOrEqual(Math.PI);
		}

		const left = makeTank({ heading: 0, id: 'p1' });
		const leftState = makeState([left]);
		const leftInput = new Map([['p1', makeInput({ left: true })]]);
		for (let i = 0; i < 200; i++) {
			stepGame(leftState, leftInput, []);
			expect(leftState.tanks.p1?.heading).toBeGreaterThanOrEqual(-Math.PI);
			expect(leftState.tanks.p1?.heading).toBeLessThanOrEqual(Math.PI);
		}
	});
});

describe('stepGame — countdown', () => {
	it('freezes tanks during countdown and finishes after COUNTDOWN_MS / TICK_MS ticks', () => {
		const tank = makeTank({ id: 'p1', x: 100, y: 100 });
		const state = createRoundState(
			DUMMY_MAZE,
			['p1'],
			[{ heading: 0, x: 100, y: 100 }],
		);
		void tank;
		const countdownTicks = Math.round(COUNTDOWN_MS / TICK_MS);
		const input = new Map([['p1', makeInput({ fire: true, forward: true })]]);

		for (let i = 0; i < countdownTicks - 1; i++) {
			const events = stepGame(state, input, []);
			expect(events).toEqual([]);
			expect(state.phase).toBe('countdown');
		}
		// Tank stayed frozen and did not fire during countdown.
		expect(state.tanks.p1?.x).toBe(100);
		expect(state.bullets).toHaveLength(0);

		const finalEvents = stepGame(state, input, []);
		expect(finalEvents).toContainEqual({ type: 'countdown-finished' });
		expect(state.phase).toBe('playing');
	});
});
