import { describe, expect, it } from 'vitest';

import { CELL_SIZE, EXTRA_WALL_REMOVAL_RATIO } from '../src/game/constants';
import { generateMaze, mazeWallRects, pickSpawns } from '../src/game/maze';
import { createRng } from '../src/game/rng';
import type { Maze } from '../src/shared/protocol';

const COLS = 9;
const ROWS = 7;

/** Passage between (r,c) and (r,c+1) is open when the vertical wall is 0. */
function canGoEast(maze: Maze, r: number, c: number): boolean {
	return c + 1 < maze.cols && maze.vWalls[r]?.[c + 1] === 0;
}

function canGoWest(maze: Maze, r: number, c: number): boolean {
	return c > 0 && maze.vWalls[r]?.[c] === 0;
}

function canGoSouth(maze: Maze, r: number, c: number): boolean {
	return r + 1 < maze.rows && maze.hWalls[r + 1]?.[c] === 0;
}

function canGoNorth(maze: Maze, r: number, c: number): boolean {
	return r > 0 && maze.hWalls[r]?.[c] === 0;
}

function reachableCount(maze: Maze): number {
	const seen = new Set<string>();
	const stack: Array<[number, number]> = [[0, 0]];
	seen.add('0,0');

	while (stack.length > 0) {
		const [r, c] = stack.pop() as [number, number];
		const moves: Array<[number, number]> = [];
		if (canGoEast(maze, r, c)) moves.push([r, c + 1]);
		if (canGoWest(maze, r, c)) moves.push([r, c - 1]);
		if (canGoSouth(maze, r, c)) moves.push([r + 1, c]);
		if (canGoNorth(maze, r, c)) moves.push([r - 1, c]);
		for (const [nr, nc] of moves) {
			const key = `${nr},${nc}`;
			if (seen.has(key)) continue;
			seen.add(key);
			stack.push([nr, nc]);
		}
	}

	return seen.size;
}

function countOpenInteriorWalls(maze: Maze): number {
	let open = 0;
	for (let r = 1; r < maze.rows; r++) {
		for (let c = 0; c < maze.cols; c++) {
			if (maze.hWalls[r]?.[c] === 0) open += 1;
		}
	}
	for (let r = 0; r < maze.rows; r++) {
		for (let c = 1; c < maze.cols; c++) {
			if (maze.vWalls[r]?.[c] === 0) open += 1;
		}
	}
	return open;
}

function countPresentWalls(maze: Maze): number {
	let count = 0;
	for (const row of maze.hWalls) for (const cell of row) if (cell === 1) count += 1;
	for (const row of maze.vWalls) for (const cell of row) if (cell === 1) count += 1;
	return count;
}

describe('generateMaze', () => {
	it('is deterministic: the same seed yields an identical maze', () => {
		const a = generateMaze(1234, COLS, ROWS);
		const b = generateMaze(1234, COLS, ROWS);
		expect(a).toEqual(b);
	});

	it('produces different mazes for different seeds', () => {
		const a = generateMaze(1, COLS, ROWS);
		const b = generateMaze(2, COLS, ROWS);
		expect(a).not.toEqual(b);
	});

	it('reports its dimensions and seed on the returned maze', () => {
		const maze = generateMaze(99, COLS, ROWS);
		expect(maze.cols).toBe(COLS);
		expect(maze.rows).toBe(ROWS);
		expect(maze.seed).toBe(99);
		expect(maze.hWalls).toHaveLength(ROWS + 1);
		expect(maze.hWalls[0]).toHaveLength(COLS);
		expect(maze.vWalls).toHaveLength(ROWS);
		expect(maze.vWalls[0]).toHaveLength(COLS + 1);
	});

	it('keeps every cell reachable from cell (0,0)', () => {
		for (const seed of [0, 1, 42, 777, 999999]) {
			const maze = generateMaze(seed, COLS, ROWS);
			expect(reachableCount(maze)).toBe(COLS * ROWS);
		}
	});

	it('walls the entire outer boundary', () => {
		const maze = generateMaze(555, COLS, ROWS);
		for (let c = 0; c < maze.cols; c++) {
			expect(maze.hWalls[0]?.[c]).toBe(1); // top
			expect(maze.hWalls[maze.rows]?.[c]).toBe(1); // bottom
		}
		for (let r = 0; r < maze.rows; r++) {
			expect(maze.vWalls[r]?.[0]).toBe(1); // left
			expect(maze.vWalls[r]?.[maze.cols]).toBe(1); // right
		}
	});

	it('braids extra openings beyond a perfect maze (loops exist)', () => {
		// A perfect maze over N cells has exactly N-1 interior openings.
		// Braiding removes additional interior walls, so there must be more.
		const perfectOpenings = COLS * ROWS - 1;
		for (const seed of [3, 17, 2024]) {
			const maze = generateMaze(seed, COLS, ROWS);
			expect(countOpenInteriorWalls(maze)).toBeGreaterThan(perfectOpenings);
		}
		// Sanity check the ratio is actually applied (non-zero removal).
		expect(EXTRA_WALL_REMOVAL_RATIO).toBeGreaterThan(0);
	});
});

describe('mazeWallRects', () => {
	it('emits exactly one rect per present wall segment', () => {
		const maze = generateMaze(321, COLS, ROWS);
		const rects = mazeWallRects(maze);
		expect(rects).toHaveLength(countPresentWalls(maze));
	});

	it('produces rects with positive dimensions within the padded world bounds', () => {
		const maze = generateMaze(321, COLS, ROWS);
		const rects = mazeWallRects(maze);
		const worldW = COLS * CELL_SIZE;
		const worldH = ROWS * CELL_SIZE;
		for (const rect of rects) {
			expect(rect.w).toBeGreaterThan(0);
			expect(rect.h).toBeGreaterThan(0);
			expect(rect.x).toBeGreaterThanOrEqual(-CELL_SIZE);
			expect(rect.y).toBeGreaterThanOrEqual(-CELL_SIZE);
			expect(rect.x).toBeLessThanOrEqual(worldW);
			expect(rect.y).toBeLessThanOrEqual(worldH);
		}
	});
});

describe('pickSpawns', () => {
	it('returns `count` distinct, in-bounds cell centers', () => {
		const maze = generateMaze(808, COLS, ROWS);
		const spawns = pickSpawns(maze, 4, createRng(808));
		expect(spawns).toHaveLength(4);

		const seen = new Set<string>();
		for (const spawn of spawns) {
			// Cell centers: col*CELL_SIZE + CELL_SIZE/2.
			const col = (spawn.x - CELL_SIZE / 2) / CELL_SIZE;
			const row = (spawn.y - CELL_SIZE / 2) / CELL_SIZE;
			expect(Number.isInteger(col)).toBe(true);
			expect(Number.isInteger(row)).toBe(true);
			expect(col).toBeGreaterThanOrEqual(0);
			expect(col).toBeLessThan(COLS);
			expect(row).toBeGreaterThanOrEqual(0);
			expect(row).toBeLessThan(ROWS);
			seen.add(`${row},${col}`);
		}
		expect(seen.size).toBe(4);
	});

	it('is deterministic for a given rng seed', () => {
		const maze = generateMaze(808, COLS, ROWS);
		const a = pickSpawns(maze, 4, createRng(5));
		const b = pickSpawns(maze, 4, createRng(5));
		expect(a).toEqual(b);
	});
});
