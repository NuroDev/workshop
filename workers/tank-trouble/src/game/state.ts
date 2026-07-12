import { COUNTDOWN_MS, TICK_MS } from '~/game/constants';
import type { Maze, Phase } from '~/shared/protocol';

export interface TankEntity {
	alive: boolean;
	heading: number;
	id: string;
	wasFiring: boolean;
	x: number;
	y: number;
}

export interface BulletEntity {
	id: string;
	ownerId: string;
	ttlTicks: number;
	vx: number;
	vy: number;
	x: number;
	y: number;
}

export interface RoundState {
	bullets: Array<BulletEntity>;
	maze: Maze;
	nextBulletId: number;
	phase: Phase;
	phaseTicks: number;
	tanks: Record<string, TankEntity>;
	tick: number;
}

export type GameEvent =
	| { type: 'countdown-finished' }
	| { type: 'intermission-finished' }
	| { bulletId: string; tankId: string; type: 'tank-killed' }
	| { type: 'round-ended'; winnerId: string | null };

/**
 * Builds a fresh {@link RoundState} in the `countdown` phase for a new round:
 * one tank per id, placed at the matching spawn, no bullets.
 *
 * @param maze - The round's maze.
 * @param tankIds - Player ids to seat, in spawn order.
 * @param spawns - Spawn points, one per `tankIds` entry (from `pickSpawns`).
 *
 * @returns The initial {@link RoundState}.
 */
export function createRoundState(
	maze: Maze,
	tankIds: Array<string>,
	spawns: Array<{ heading: number; x: number; y: number }>,
): RoundState {
	const tanks: Record<string, TankEntity> = {};

	tankIds.forEach((id, index) => {
		const spawn = spawns[index];
		if (!spawn) return;
		tanks[id] = {
			alive: true,
			heading: spawn.heading,
			id,
			wasFiring: false,
			x: spawn.x,
			y: spawn.y,
		};
	});

	return {
		bullets: [],
		maze,
		nextBulletId: 0,
		phase: 'countdown',
		phaseTicks: Math.round(COUNTDOWN_MS / TICK_MS),
		tanks,
		tick: 0,
	};
}
