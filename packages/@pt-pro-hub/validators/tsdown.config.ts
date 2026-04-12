import { defineConfig } from 'tsdown';

export default defineConfig(({ watch = false }) => ({
	clean: !watch,
	dts: true,
	entry: {
		billing: 'src/billing.ts',
		client: 'src/client.ts',
		exercise: 'src/exercise.ts',
		habit: 'src/habit.ts',
		index: 'src/index.ts',
		message: 'src/message.ts',
		notification: 'src/notification.ts',
		nutrition: 'src/nutrition.ts',
		payment: 'src/payment.ts',
		progress: 'src/progress.ts',
		session: 'src/session.ts',
		settings: 'src/settings.ts',
		workout: 'src/workout.ts',
	},
	format: ['esm', 'cjs'],
}));
