#!/usr/bin/env bun
/**
 * Exercise Seed Data
 *
 * Seeds a tenant D1 with a starter exercise library.
 * Exports the data for use in the provisioning script.
 *
 * Usage:
 *   bun run scripts/seed-exercises.ts --database-id <D1_UUID>
 *
 * Required env vars: CF_ACCOUNT_ID, CF_API_TOKEN
 */

import { nanoid } from 'nanoid';

interface SeedExercise {
	category: string;
	difficulty: string;
	equipment?: string;
	name: string;
	primaryMuscleGroup: string;
}

export const SEED_EXERCISES: Array<SeedExercise> = [
	// ── Chest ──
	{
		category: 'barbell',
		difficulty: 'intermediate',
		equipment: 'Barbell, Bench',
		name: 'Barbell Bench Press',
		primaryMuscleGroup: 'chest',
	},
	{
		category: 'barbell',
		difficulty: 'intermediate',
		equipment: 'Barbell, Incline Bench',
		name: 'Incline Barbell Bench Press',
		primaryMuscleGroup: 'chest',
	},
	{
		category: 'dumbbell',
		difficulty: 'beginner',
		equipment: 'Dumbbells, Bench',
		name: 'Dumbbell Bench Press',
		primaryMuscleGroup: 'chest',
	},
	{
		category: 'dumbbell',
		difficulty: 'beginner',
		equipment: 'Dumbbells, Incline Bench',
		name: 'Incline Dumbbell Press',
		primaryMuscleGroup: 'chest',
	},
	{
		category: 'dumbbell',
		difficulty: 'beginner',
		equipment: 'Dumbbells, Bench',
		name: 'Dumbbell Flyes',
		primaryMuscleGroup: 'chest',
	},
	{
		category: 'cable',
		difficulty: 'beginner',
		equipment: 'Cable Machine',
		name: 'Cable Flyes',
		primaryMuscleGroup: 'chest',
	},
	{
		category: 'bodyweight',
		difficulty: 'beginner',
		name: 'Push-Ups',
		primaryMuscleGroup: 'chest',
	},
	{
		category: 'bodyweight',
		difficulty: 'intermediate',
		name: 'Dips (Chest)',
		primaryMuscleGroup: 'chest',
	},
	{
		category: 'machine',
		difficulty: 'beginner',
		equipment: 'Chest Press Machine',
		name: 'Machine Chest Press',
		primaryMuscleGroup: 'chest',
	},

	// ── Back ──
	{
		category: 'barbell',
		difficulty: 'intermediate',
		equipment: 'Barbell',
		name: 'Barbell Bent-Over Row',
		primaryMuscleGroup: 'back',
	},
	{
		category: 'dumbbell',
		difficulty: 'beginner',
		equipment: 'Dumbbell, Bench',
		name: 'Single-Arm Dumbbell Row',
		primaryMuscleGroup: 'back',
	},
	{
		category: 'bodyweight',
		difficulty: 'intermediate',
		equipment: 'Pull-Up Bar',
		name: 'Pull-Ups',
		primaryMuscleGroup: 'back',
	},
	{
		category: 'bodyweight',
		difficulty: 'beginner',
		equipment: 'Pull-Up Bar',
		name: 'Chin-Ups',
		primaryMuscleGroup: 'back',
	},
	{
		category: 'cable',
		difficulty: 'beginner',
		equipment: 'Lat Pulldown Machine',
		name: 'Lat Pulldown',
		primaryMuscleGroup: 'lats',
	},
	{
		category: 'cable',
		difficulty: 'beginner',
		equipment: 'Cable Machine',
		name: 'Seated Cable Row',
		primaryMuscleGroup: 'back',
	},
	{
		category: 'barbell',
		difficulty: 'advanced',
		equipment: 'Barbell',
		name: 'Deadlift',
		primaryMuscleGroup: 'back',
	},
	{
		category: 'barbell',
		difficulty: 'intermediate',
		equipment: 'T-Bar Row Machine',
		name: 'T-Bar Row',
		primaryMuscleGroup: 'back',
	},
	{
		category: 'cable',
		difficulty: 'beginner',
		equipment: 'Cable Machine',
		name: 'Face Pulls',
		primaryMuscleGroup: 'back',
	},

	// ── Shoulders ──
	{
		category: 'barbell',
		difficulty: 'intermediate',
		equipment: 'Barbell',
		name: 'Overhead Press',
		primaryMuscleGroup: 'shoulders',
	},
	{
		category: 'dumbbell',
		difficulty: 'beginner',
		equipment: 'Dumbbells',
		name: 'Dumbbell Shoulder Press',
		primaryMuscleGroup: 'shoulders',
	},
	{
		category: 'dumbbell',
		difficulty: 'beginner',
		equipment: 'Dumbbells',
		name: 'Lateral Raises',
		primaryMuscleGroup: 'shoulders',
	},
	{
		category: 'dumbbell',
		difficulty: 'beginner',
		equipment: 'Dumbbells',
		name: 'Front Raises',
		primaryMuscleGroup: 'shoulders',
	},
	{
		category: 'dumbbell',
		difficulty: 'intermediate',
		equipment: 'Dumbbells',
		name: 'Arnold Press',
		primaryMuscleGroup: 'shoulders',
	},
	{
		category: 'dumbbell',
		difficulty: 'beginner',
		equipment: 'Dumbbells',
		name: 'Reverse Flyes',
		primaryMuscleGroup: 'shoulders',
	},
	{
		category: 'barbell',
		difficulty: 'intermediate',
		equipment: 'Barbell',
		name: 'Upright Row',
		primaryMuscleGroup: 'shoulders',
	},

	// ── Biceps ──
	{
		category: 'barbell',
		difficulty: 'beginner',
		equipment: 'Barbell',
		name: 'Barbell Curl',
		primaryMuscleGroup: 'biceps',
	},
	{
		category: 'dumbbell',
		difficulty: 'beginner',
		equipment: 'Dumbbells',
		name: 'Dumbbell Bicep Curl',
		primaryMuscleGroup: 'biceps',
	},
	{
		category: 'dumbbell',
		difficulty: 'beginner',
		equipment: 'Dumbbells',
		name: 'Hammer Curls',
		primaryMuscleGroup: 'biceps',
	},
	{
		category: 'cable',
		difficulty: 'beginner',
		equipment: 'Cable Machine',
		name: 'Cable Curls',
		primaryMuscleGroup: 'biceps',
	},
	{
		category: 'dumbbell',
		difficulty: 'intermediate',
		equipment: 'Dumbbell, Preacher Bench',
		name: 'Preacher Curls',
		primaryMuscleGroup: 'biceps',
	},
	{
		category: 'dumbbell',
		difficulty: 'intermediate',
		equipment: 'Dumbbell, Incline Bench',
		name: 'Incline Dumbbell Curl',
		primaryMuscleGroup: 'biceps',
	},

	// ── Triceps ──
	{
		category: 'cable',
		difficulty: 'beginner',
		equipment: 'Cable Machine',
		name: 'Tricep Pushdowns',
		primaryMuscleGroup: 'triceps',
	},
	{
		category: 'cable',
		difficulty: 'beginner',
		equipment: 'Cable Machine, Rope',
		name: 'Rope Tricep Extensions',
		primaryMuscleGroup: 'triceps',
	},
	{
		category: 'dumbbell',
		difficulty: 'intermediate',
		equipment: 'Dumbbell',
		name: 'Overhead Tricep Extension',
		primaryMuscleGroup: 'triceps',
	},
	{
		category: 'barbell',
		difficulty: 'intermediate',
		equipment: 'EZ Bar, Bench',
		name: 'Skull Crushers',
		primaryMuscleGroup: 'triceps',
	},
	{
		category: 'bodyweight',
		difficulty: 'intermediate',
		equipment: 'Bench',
		name: 'Bench Dips',
		primaryMuscleGroup: 'triceps',
	},
	{
		category: 'barbell',
		difficulty: 'intermediate',
		equipment: 'Barbell, Bench',
		name: 'Close-Grip Bench Press',
		primaryMuscleGroup: 'triceps',
	},

	// ── Quadriceps ──
	{
		category: 'barbell',
		difficulty: 'intermediate',
		equipment: 'Barbell, Squat Rack',
		name: 'Barbell Back Squat',
		primaryMuscleGroup: 'quadriceps',
	},
	{
		category: 'barbell',
		difficulty: 'intermediate',
		equipment: 'Barbell, Squat Rack',
		name: 'Front Squat',
		primaryMuscleGroup: 'quadriceps',
	},
	{
		category: 'machine',
		difficulty: 'beginner',
		equipment: 'Leg Press Machine',
		name: 'Leg Press',
		primaryMuscleGroup: 'quadriceps',
	},
	{
		category: 'machine',
		difficulty: 'beginner',
		equipment: 'Leg Extension Machine',
		name: 'Leg Extensions',
		primaryMuscleGroup: 'quadriceps',
	},
	{
		category: 'dumbbell',
		difficulty: 'beginner',
		equipment: 'Dumbbells',
		name: 'Walking Lunges',
		primaryMuscleGroup: 'quadriceps',
	},
	{
		category: 'dumbbell',
		difficulty: 'beginner',
		equipment: 'Dumbbells',
		name: 'Bulgarian Split Squats',
		primaryMuscleGroup: 'quadriceps',
	},
	{
		category: 'bodyweight',
		difficulty: 'beginner',
		name: 'Goblet Squat',
		primaryMuscleGroup: 'quadriceps',
	},

	// ── Hamstrings / Glutes ──
	{
		category: 'barbell',
		difficulty: 'intermediate',
		equipment: 'Barbell',
		name: 'Romanian Deadlift',
		primaryMuscleGroup: 'hamstrings',
	},
	{
		category: 'machine',
		difficulty: 'beginner',
		equipment: 'Leg Curl Machine',
		name: 'Lying Leg Curls',
		primaryMuscleGroup: 'hamstrings',
	},
	{
		category: 'machine',
		difficulty: 'beginner',
		equipment: 'Leg Curl Machine',
		name: 'Seated Leg Curls',
		primaryMuscleGroup: 'hamstrings',
	},
	{
		category: 'barbell',
		difficulty: 'intermediate',
		equipment: 'Barbell, Bench',
		name: 'Barbell Hip Thrust',
		primaryMuscleGroup: 'glutes',
	},
	{
		category: 'bodyweight',
		difficulty: 'beginner',
		name: 'Glute Bridge',
		primaryMuscleGroup: 'glutes',
	},
	{
		category: 'cable',
		difficulty: 'beginner',
		equipment: 'Cable Machine',
		name: 'Cable Pull-Throughs',
		primaryMuscleGroup: 'glutes',
	},

	// ── Calves ──
	{
		category: 'machine',
		difficulty: 'beginner',
		equipment: 'Calf Raise Machine',
		name: 'Standing Calf Raises',
		primaryMuscleGroup: 'calves',
	},
	{
		category: 'machine',
		difficulty: 'beginner',
		equipment: 'Seated Calf Machine',
		name: 'Seated Calf Raises',
		primaryMuscleGroup: 'calves',
	},

	// ── Core ──
	{
		category: 'bodyweight',
		difficulty: 'beginner',
		name: 'Plank',
		primaryMuscleGroup: 'abs',
	},
	{
		category: 'bodyweight',
		difficulty: 'beginner',
		name: 'Crunches',
		primaryMuscleGroup: 'abs',
	},
	{
		category: 'bodyweight',
		difficulty: 'intermediate',
		name: 'Hanging Leg Raises',
		primaryMuscleGroup: 'abs',
	},
	{
		category: 'cable',
		difficulty: 'beginner',
		equipment: 'Cable Machine',
		name: 'Cable Woodchops',
		primaryMuscleGroup: 'obliques',
	},
	{
		category: 'bodyweight',
		difficulty: 'beginner',
		name: 'Russian Twists',
		primaryMuscleGroup: 'obliques',
	},
	{
		category: 'bodyweight',
		difficulty: 'intermediate',
		name: 'Ab Wheel Rollout',
		primaryMuscleGroup: 'abs',
	},

	// ── Cardio ──
	{
		category: 'cardio',
		difficulty: 'beginner',
		equipment: 'Treadmill',
		name: 'Treadmill Run',
		primaryMuscleGroup: 'full_body',
	},
	{
		category: 'cardio',
		difficulty: 'beginner',
		equipment: 'Rowing Machine',
		name: 'Rowing Machine',
		primaryMuscleGroup: 'full_body',
	},
	{
		category: 'cardio',
		difficulty: 'beginner',
		equipment: 'Stationary Bike',
		name: 'Stationary Bike',
		primaryMuscleGroup: 'full_body',
	},
	{
		category: 'cardio',
		difficulty: 'intermediate',
		name: 'Battle Ropes',
		primaryMuscleGroup: 'full_body',
	},
	{
		category: 'cardio',
		difficulty: 'beginner',
		name: 'Jump Rope',
		primaryMuscleGroup: 'full_body',
	},

	// ── Flexibility ──
	{
		category: 'flexibility',
		difficulty: 'beginner',
		name: 'Hamstring Stretch',
		primaryMuscleGroup: 'hamstrings',
	},
	{
		category: 'flexibility',
		difficulty: 'beginner',
		name: 'Quad Stretch',
		primaryMuscleGroup: 'quadriceps',
	},
	{
		category: 'flexibility',
		difficulty: 'beginner',
		name: 'Hip Flexor Stretch',
		primaryMuscleGroup: 'hip_flexors',
	},
	{
		category: 'flexibility',
		difficulty: 'beginner',
		name: 'Chest Doorway Stretch',
		primaryMuscleGroup: 'chest',
	},
	{
		category: 'flexibility',
		difficulty: 'beginner',
		name: 'Cat-Cow Stretch',
		primaryMuscleGroup: 'back',
	},
];

// ──────────────────────────────────────────
// CLI runner
// ──────────────────────────────────────────

async function main() {
	const databaseIdArg = process.argv.find(
		(_, i) => process.argv[i - 1] === '--database-id',
	);
	const accountId = process.env.CF_ACCOUNT_ID;
	const apiToken = process.env.CF_API_TOKEN;

	if (!databaseIdArg || !accountId || !apiToken) {
		console.error('Usage: bun run scripts/seed-exercises.ts --database-id <D1_UUID>');
		console.error('Required env vars: CF_ACCOUNT_ID, CF_API_TOKEN');
		process.exit(1);
	}

	console.log(`Seeding ${SEED_EXERCISES.length} exercises...`);

	const now = Date.now();
	let inserted = 0;

	for (const exercise of SEED_EXERCISES) {
		const id = `exe_${nanoid()}`;
		const sql = `INSERT INTO exercises (id, name, category, primary_muscle_group, difficulty, equipment, is_global, created_at, updated_at) VALUES ('${id}', '${exercise.name.replace(/'/g, "''")}', '${exercise.category}', '${exercise.primaryMuscleGroup}', '${exercise.difficulty}', ${exercise.equipment ? `'${exercise.equipment.replace(/'/g, "''")}'` : 'NULL'}, 1, ${now}, ${now})`;

		const res = await fetch(
			`https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseIdArg}/query`,
			{
				body: JSON.stringify({ sql }),
				headers: {
					Authorization: `Bearer ${apiToken}`,
					'Content-Type': 'application/json',
				},
				method: 'POST',
			},
		);

		const data = (await res.json()) as { success: boolean };
		if (data.success) {
			inserted++;
		} else {
			console.error(`Failed to insert: ${exercise.name}`);
		}
	}

	console.log(`Done! Inserted ${inserted}/${SEED_EXERCISES.length} exercises.`);
}

main();
