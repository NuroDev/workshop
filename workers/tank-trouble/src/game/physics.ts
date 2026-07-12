import {
	BULLET_RADIUS,
	BULLET_SPEED,
	BULLET_SUBSTEPS,
	BULLET_TTL_MS,
	INTERMISSION_MS,
	MAX_LIVE_BULLETS,
	TANK_MOVE_SPEED,
	TANK_RADIUS,
	TANK_REVERSE_SPEED,
	TANK_ROT_SPEED,
	TICK_MS,
} from '~/game/constants';
import type { WallRect } from '~/game/maze';
import type { BulletEntity, GameEvent, RoundState, TankEntity } from '~/game/state';
import type { PlayerInput } from '~/shared/protocol';

// oxlint-disable max-params -- matches the spec's mandated (cx, cy, r, rect) signature
/**
 * Circle vs axis-aligned-rectangle collision test with penetration depth and
 * an outward normal.
 *
 * @param cx - Circle center x.
 * @param cy - Circle center y.
 * @param r - Circle radius.
 * @param rect - Rectangle to test against.
 *
 * @returns The push-out normal and depth, or `null` when there is no overlap.
 */
export function resolveCircleRect(
	cx: number,
	cy: number,
	r: number,
	rect: WallRect,
): { nx: number; ny: number; push: number } | null {
	const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
	const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
	const dx = cx - closestX;
	const dy = cy - closestY;
	const distSq = dx * dx + dy * dy;

	if (distSq >= r * r) return null;

	if (distSq > 0) {
		const dist = Math.sqrt(distSq);
		return { nx: dx / dist, ny: dy / dist, push: r - dist };
	}

	const left = cx - rect.x;
	const right = rect.x + rect.w - cx;
	const top = cy - rect.y;
	const bottom = rect.y + rect.h - cy;
	const min = Math.min(left, right, top, bottom);

	if (min === left) return { nx: -1, ny: 0, push: r + left };
	if (min === right) return { nx: 1, ny: 0, push: r + right };
	if (min === top) return { nx: 0, ny: -1, push: r + top };
	return { nx: 0, ny: 1, push: r + bottom };
}
// oxlint-enable max-params

function resolveTankWalls(tank: TankEntity, walls: Array<WallRect>): void {
	for (const wall of walls) {
		const hit = resolveCircleRect(tank.x, tank.y, TANK_RADIUS, wall);
		if (!hit) continue;
		tank.x += hit.nx * hit.push;
		tank.y += hit.ny * hit.push;
	}
}

function fireBullet(state: RoundState, tank: TankEntity): void {
	const liveCount = state.bullets.filter((bullet) => bullet.ownerId === tank.id).length;
	if (liveCount >= MAX_LIVE_BULLETS) return;

	const spawnDistance = TANK_RADIUS + BULLET_RADIUS + 2;
	const bullet: BulletEntity = {
		id: `b${state.nextBulletId}`,
		ownerId: tank.id,
		ttlTicks: Math.round(BULLET_TTL_MS / TICK_MS),
		vx: Math.cos(tank.heading) * BULLET_SPEED,
		vy: Math.sin(tank.heading) * BULLET_SPEED,
		x: tank.x + Math.cos(tank.heading) * spawnDistance,
		y: tank.y + Math.sin(tank.heading) * spawnDistance,
	};
	state.nextBulletId += 1;
	state.bullets.push(bullet);
}

function stepTanks(
	state: RoundState,
	inputs: ReadonlyMap<string, PlayerInput>,
	walls: Array<WallRect>,
): void {
	const dt = TICK_MS / 1000;

	for (const tank of Object.values(state.tanks)) {
		if (!tank.alive) continue;

		const input = inputs.get(tank.id);
		if (!input) {
			tank.wasFiring = false;
			continue;
		}

		if (input.left) tank.heading -= TANK_ROT_SPEED * dt;
		if (input.right) tank.heading += TANK_ROT_SPEED * dt;

		let speed = 0;
		if (input.forward) speed += TANK_MOVE_SPEED;
		if (input.reverse) speed -= TANK_REVERSE_SPEED;

		if (speed !== 0) {
			tank.x += Math.cos(tank.heading) * speed * dt;
			tank.y += Math.sin(tank.heading) * speed * dt;
			resolveTankWalls(tank, walls);
		}

		if (input.fire && !tank.wasFiring) fireBullet(state, tank);
		tank.wasFiring = input.fire;
	}
}

function stepBullets(state: RoundState, walls: Array<WallRect>): Array<GameEvent> {
	const events: Array<GameEvent> = [];
	const dt = TICK_MS / 1000 / BULLET_SUBSTEPS;
	const remaining: Array<BulletEntity> = [];

	for (const bullet of state.bullets) {
		let consumed = false;

		for (let step = 0; step < BULLET_SUBSTEPS && !consumed; step++) {
			bullet.x += bullet.vx * dt;
			bullet.y += bullet.vy * dt;

			for (const wall of walls) {
				const hit = resolveCircleRect(bullet.x, bullet.y, BULLET_RADIUS, wall);
				if (!hit) continue;
				bullet.x += hit.nx * hit.push;
				bullet.y += hit.ny * hit.push;
				if (hit.nx !== 0) bullet.vx = -bullet.vx;
				if (hit.ny !== 0) bullet.vy = -bullet.vy;
			}

			for (const tank of Object.values(state.tanks)) {
				if (!tank.alive) continue;
				const dx = tank.x - bullet.x;
				const dy = tank.y - bullet.y;
				const radii = TANK_RADIUS + BULLET_RADIUS;
				if (dx * dx + dy * dy > radii * radii) continue;

				tank.alive = false;
				events.push({
					bulletId: bullet.id,
					tankId: tank.id,
					type: 'tank-killed',
				});
				consumed = true;
				break;
			}
		}

		if (consumed) continue;

		bullet.ttlTicks -= 1;
		if (bullet.ttlTicks > 0) remaining.push(bullet);
	}

	state.bullets = remaining;
	return events;
}

function checkRoundEnd(state: RoundState): Array<GameEvent> {
	const tanks = Object.values(state.tanks);
	if (tanks.length < 2) return [];

	const alive = tanks.filter((tank) => tank.alive);
	if (alive.length > 1) return [];

	const winner = alive[0];
	const winnerId = winner ? winner.id : null;
	state.phase = 'round-end';
	state.phaseTicks = Math.round(INTERMISSION_MS / TICK_MS);

	return [{ type: 'round-ended', winnerId }];
}

/**
 * Advances a {@link RoundState} by exactly one `TICK_MS` tick, mutating
 * `state` in place. Deterministic: no wall-clock reads, no randomness.
 *
 * @param state - The round to advance (mutated).
 * @param inputs - Latest known input per tank id.
 * @param walls - The round's maze walls, pre-expanded to rects.
 *
 * @returns Events raised by this tick, in order.
 */
export function stepGame(
	state: RoundState,
	inputs: ReadonlyMap<string, PlayerInput>,
	walls: Array<WallRect>,
): Array<GameEvent> {
	state.tick += 1;

	if (state.phase === 'countdown') {
		state.phaseTicks -= 1;
		if (state.phaseTicks > 0) return [];
		state.phase = 'playing';
		return [{ type: 'countdown-finished' }];
	}

	if (state.phase === 'round-end') {
		state.phaseTicks -= 1;
		if (state.phaseTicks > 0) return [];
		return [{ type: 'intermission-finished' }];
	}

	if (state.phase !== 'playing') return [];

	stepTanks(state, inputs, walls);
	const bulletEvents = stepBullets(state, walls);
	const roundEndEvents = checkRoundEnd(state);

	return [...bulletEvents, ...roundEndEvents];
}
