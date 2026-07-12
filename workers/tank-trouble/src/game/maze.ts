import { CELL_SIZE, EXTRA_WALL_REMOVAL_RATIO, WALL_THICKNESS } from '~/game/constants';
import { createRng } from '~/game/rng';
import type { Maze } from '~/shared/protocol';

export interface WallRect {
	h: number;
	w: number;
	x: number;
	y: number;
}

type WallGrid = Array<Array<0 | 1>>;

function createWallGrid(rows: number, cols: number): WallGrid {
	return Array.from({ length: rows }, () =>
		Array.from({ length: cols }, () => 1 as const),
	);
}

function shuffle<T>(items: Array<T>, rng: () => number): Array<T> {
	const shuffled = [...items];
	for (let i = shuffled.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		const a = shuffled[i];
		const b = shuffled[j];
		if (a === undefined || b === undefined) continue;
		shuffled[i] = b;
		shuffled[j] = a;
	}
	return shuffled;
}

interface Direction {
	dc: number;
	dr: number;
}

const DIRECTIONS: Array<Direction> = [
	{ dc: 0, dr: -1 }, // north
	{ dc: 0, dr: 1 }, // south
	{ dc: -1, dr: 0 }, // west
	{ dc: 1, dr: 0 }, // east
];

/**
 * Iterative recursive-backtracker maze carve, followed by a seeded braiding
 * pass that removes a fraction of the remaining interior walls to create
 * loops.
 *
 * @param seed - Deterministic RNG seed; same seed always yields the same maze.
 * @param cols - Grid width in cells.
 * @param rows - Grid height in cells.
 *
 * @returns The generated {@link Maze}.
 */
export function generateMaze(seed: number, cols: number, rows: number): Maze {
	const rng = createRng(seed);
	const hWalls = createWallGrid(rows + 1, cols);
	const vWalls = createWallGrid(rows, cols + 1);
	const visited = createWallGrid(rows, cols).map((row) => row.map(() => false));

	const stack: Array<[number, number]> = [[0, 0]];
	const firstRow = visited[0];
	if (firstRow) firstRow[0] = true;

	while (stack.length > 0) {
		const current = stack[stack.length - 1];
		if (!current) break;
		const [c, r] = current;

		const neighbors = shuffle(DIRECTIONS, rng)
			.map((direction) => ({ c: c + direction.dc, r: r + direction.dr }))
			.filter(
				(cell) => cell.c >= 0 && cell.c < cols && cell.r >= 0 && cell.r < rows,
			)
			.filter((cell) => visited[cell.r]?.[cell.c] === false);

		const next = neighbors[0];
		if (!next) {
			stack.pop();
			continue;
		}

		if (next.c === c + 1) vWalls[r]?.splice(c + 1, 1, 0);
		else if (next.c === c - 1) vWalls[r]?.splice(c, 1, 0);
		else if (next.r === r + 1) hWalls[r + 1]?.splice(c, 1, 0);
		else if (next.r === r - 1) hWalls[r]?.splice(c, 1, 0);

		const nextVisitedRow = visited[next.r];
		if (nextVisitedRow) nextVisitedRow[next.c] = true;
		stack.push([next.c, next.r]);
	}

	braidMaze({ cols, hWalls, rng, rows, vWalls });

	return { cols, hWalls, rows, seed, vWalls };
}

interface BraidMazeOptions {
	cols: number;
	hWalls: WallGrid;
	rng: () => number;
	rows: number;
	vWalls: WallGrid;
}

function braidMaze({ cols, hWalls, rng, rows, vWalls }: BraidMazeOptions): void {
	const interiorHWalls: Array<[number, number]> = [];
	for (let r = 1; r < rows; r++) {
		for (let c = 0; c < cols; c++) {
			if (hWalls[r]?.[c] === 1) interiorHWalls.push([r, c]);
		}
	}

	const interiorVWalls: Array<[number, number]> = [];
	for (let r = 0; r < rows; r++) {
		for (let c = 1; c < cols; c++) {
			if (vWalls[r]?.[c] === 1) interiorVWalls.push([r, c]);
		}
	}

	const candidates = shuffle(
		[
			...interiorHWalls.map(([r, c]) => ({ c, grid: hWalls, r })),
			...interiorVWalls.map(([r, c]) => ({ c, grid: vWalls, r })),
		],
		rng,
	);

	const removeCount = Math.floor(candidates.length * EXTRA_WALL_REMOVAL_RATIO);
	for (let i = 0; i < removeCount; i++) {
		const candidate = candidates[i];
		if (!candidate) continue;
		candidate.grid[candidate.r]?.splice(candidate.c, 1, 0);
	}
}

/**
 * Expands each maze wall segment into a collision/render rectangle, thickened
 * by {@link WALL_THICKNESS} on each side so adjoining segments meet cleanly at
 * corners.
 *
 * @param maze - The maze to expand.
 *
 * @returns One {@link WallRect} per present wall segment.
 */
export function mazeWallRects(maze: Maze): Array<WallRect> {
	const rects: Array<WallRect> = [];
	const half = WALL_THICKNESS / 2;

	for (let r = 0; r < maze.hWalls.length; r++) {
		const row = maze.hWalls[r];
		if (!row) continue;
		for (let c = 0; c < row.length; c++) {
			if (row[c] !== 1) continue;
			rects.push({
				h: WALL_THICKNESS,
				w: CELL_SIZE + WALL_THICKNESS,
				x: c * CELL_SIZE - half,
				y: r * CELL_SIZE - half,
			});
		}
	}

	for (let r = 0; r < maze.vWalls.length; r++) {
		const row = maze.vWalls[r];
		if (!row) continue;
		for (let c = 0; c < row.length; c++) {
			if (row[c] !== 1) continue;
			rects.push({
				h: CELL_SIZE + WALL_THICKNESS,
				w: WALL_THICKNESS,
				x: c * CELL_SIZE - half,
				y: r * CELL_SIZE - half,
			});
		}
	}

	return rects;
}

/**
 * Picks `count` distinct cell centers for tank spawns, best-effort spacing
 * them at least 2 cells apart (Manhattan distance), with random headings.
 *
 * @param maze - The maze to spawn into.
 * @param count - Number of spawn points to pick.
 * @param rng - Deterministic RNG (from {@link createRng}).
 *
 * @returns `count` spawn points.
 */
export function pickSpawns(
	maze: Maze,
	count: number,
	rng: () => number,
): Array<{ heading: number; x: number; y: number }> {
	const totalCells = maze.cols * maze.rows;
	const chosen: Array<{ col: number; row: number }> = [];

	for (let i = 0; i < count; i++) {
		let best: { col: number; row: number } | null = null;

		for (let attempt = 0; attempt < 50; attempt++) {
			const index = Math.floor(rng() * totalCells);
			const col = index % maze.cols;
			const row = Math.floor(index / maze.cols);
			if (chosen.some((cell) => cell.col === col && cell.row === row)) continue;

			const farEnough = chosen.every(
				(cell) => Math.abs(cell.col - col) + Math.abs(cell.row - row) >= 2,
			);
			if (farEnough) {
				best = { col, row };
				break;
			}
			if (!best) best = { col, row };
		}

		if (!best) {
			for (let index = 0; index < totalCells; index++) {
				const col = index % maze.cols;
				const row = Math.floor(index / maze.cols);
				if (!chosen.some((cell) => cell.col === col && cell.row === row)) {
					best = { col, row };
					break;
				}
			}
		}

		chosen.push(best ?? { col: 0, row: 0 });
	}

	return chosen.map((cell) => ({
		heading: rng() * Math.PI * 2,
		x: cell.col * CELL_SIZE + CELL_SIZE / 2,
		y: cell.row * CELL_SIZE + CELL_SIZE / 2,
	}));
}
