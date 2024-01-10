import defaultTheme from 'tailwindcss/defaultTheme';

import TypographyPlugin from '@tailwindcss/typography';
import AnimatePlugin from 'tailwindcss-animate';

import type { Config } from 'tailwindcss';

const defineConfig = <T extends Config>(config: T): T => config;

export default defineConfig({
	content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
	darkMode: 'class',
	plugins: [TypographyPlugin, AnimatePlugin],
	theme: {
		extend: {
			animation: {
				'scroll-text': 'scroll-text 10s linear infinite',
			},
			colors: {
				gray: {
					50: '#f9fafb',
					100: '#eaeaeb',
					200: '#cacbcd',
					300: '#a7a9ac',
					400: '#696c71',
					500: '#282d34',
					600: '#24292f',
					700: '#181b20',
					800: '#121518',
					900: '#0c0e10',
				},
				primary: {
					50: '#32a4ff',
					100: '#289aff',
					200: '#1e90ff',
					300: '#1486ff',
					400: '#0a7cff',
					500: '#0072ff',
					600: '#0068f5',
					700: '#005eeb',
					800: '#0054e1',
					900: '#004ad7',
				},
			},
			fontFamily: {
				sans: ['Inter', ...defaultTheme.fontFamily.sans],
			},
			keyframes: {
				'scroll-text': {
					'0%': { transform: 'translate3d(0, 0, 0)' },
					'100%': { transform: 'translate3d(-50%, 0, 0)' },
				},
			},
			scale: {
				105: '1.05',
			},
		},
	},
});
