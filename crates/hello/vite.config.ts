import { defineConfig } from 'vite-plus';

export default defineConfig({
	run: {
		tasks: {
			'task:build': {
				cache: {
					input: [
						{
							auto: true,
						},
						'!target/**',
					],
					output: ['target/release/**'],
				},
				command: 'cargo build --release --target-dir ./target -p hello',
			},
			'task:check': {
				cache: false,
				command: `cargo fmt --check -p hello && cargo clippy --target-dir ./target -p hello -- -D warnings`,
			},
			'task:format': {
				cache: false,
				command: 'cargo fmt -p hello',
			},
			'task:lint': {
				cache: false,
				command: `cargo clippy --fix --allow-dirty --target-dir ./target -p hello`,
			},
			'task:test': {
				cache: false,
				command: 'cargo test --target-dir ./target -p hello',
			},
			'task:typecheck': {
				cache: false,
				command: 'cargo check --target-dir ./target -p hello',
			},
		},
	},
});
