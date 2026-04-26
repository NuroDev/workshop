import { createServerFn } from '@tanstack/react-start';
import { getCookie, setCookie } from '@tanstack/react-start/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getSession } from '~/actions/auth.action';
import { db } from '~/db';

const ACCENT_COLOR_COOKIE = 'accent-color';
const THEME_COOKIE = 'theme';

const AccentColorSchema = z.enum([
	'blue',
	'green',
	'orange',
	'pink',
	'purple',
	'red',
	'teal',
]);
export type AccentColor = z.infer<typeof AccentColorSchema>;

const ThemeSchema = z.enum(['system', 'light', 'dark']);
export type Theme = z.infer<typeof ThemeSchema>;

export const getThemePreference = createServerFn({ method: 'GET' }).handler(
	async (): Promise<Theme> => {
		const cookie = getCookie(THEME_COOKIE);
		const parsed = ThemeSchema.safeParse(cookie);
		if (parsed.success) return parsed.data;

		const session = await getSession();
		if (session?.user) {
			const settings = await db.client
				.select({ theme: db.schema.userSettings.theme })
				.from(db.schema.userSettings)
				.where(eq(db.schema.userSettings.userId, session.user.id))
				.get();

			if (settings?.theme) {
				const dbParsed = ThemeSchema.safeParse(settings.theme);
				if (dbParsed.success) {
					setCookie(THEME_COOKIE, dbParsed.data, {
						httpOnly: false,
						maxAge: 60 * 60 * 24 * 365,
						path: '/',
						sameSite: 'lax',
					});
					return dbParsed.data;
				}
			}
		}

		return 'system';
	},
);

export const setThemePreference = createServerFn({ method: 'POST' })
	.inputValidator((data: unknown) => ThemeSchema.parse(data))
	.handler(async ({ data: theme }) => {
		setCookie(THEME_COOKIE, theme, {
			httpOnly: false,
			maxAge: 60 * 60 * 24 * 365,
			path: '/',
			sameSite: 'lax',
		});

		const session = await getSession();

		if (session?.user) {
			const now = new Date();
			const existing = await db.client
				.select()
				.from(db.schema.userSettings)
				.where(eq(db.schema.userSettings.userId, session.user.id))
				.get();

			if (existing) {
				await db.client
					.update(db.schema.userSettings)
					.set({ theme, updatedAt: now })
					.where(eq(db.schema.userSettings.userId, session.user.id));
			} else {
				await db.client.insert(db.schema.userSettings).values({
					createdAt: now,
					id: crypto.randomUUID(),
					theme,
					updatedAt: now,
					userId: session.user.id,
				});
			}
		}

		return { theme };
	});

export const getAccentColor = createServerFn({ method: 'GET' }).handler(
	async (): Promise<AccentColor> => {
		const cookie = getCookie(ACCENT_COLOR_COOKIE);
		const parsed = AccentColorSchema.safeParse(cookie);
		if (parsed.success) return parsed.data;

		const session = await getSession();
		if (session?.user) {
			const settings = await db.client
				.select({ accentColor: db.schema.userSettings.accentColor })
				.from(db.schema.userSettings)
				.where(eq(db.schema.userSettings.userId, session.user.id))
				.get();

			if (settings?.accentColor) {
				const dbParsed = AccentColorSchema.safeParse(settings.accentColor);
				if (dbParsed.success) {
					setCookie(ACCENT_COLOR_COOKIE, dbParsed.data, {
						httpOnly: false,
						maxAge: 60 * 60 * 24 * 365,
						path: '/',
						sameSite: 'lax',
					});
					return dbParsed.data;
				}
			}
		}

		return 'blue';
	},
);

export const setAccentColor = createServerFn({ method: 'POST' })
	.inputValidator((data: unknown) => AccentColorSchema.parse(data))
	.handler(async ({ data: accentColor }) => {
		setCookie(ACCENT_COLOR_COOKIE, accentColor, {
			httpOnly: false,
			maxAge: 60 * 60 * 24 * 365,
			path: '/',
			sameSite: 'lax',
		});

		const session = await getSession();
		if (session?.user) {
			const now = new Date();
			const existing = await db.client
				.select()
				.from(db.schema.userSettings)
				.where(eq(db.schema.userSettings.userId, session.user.id))
				.get();

			if (existing) {
				await db.client
					.update(db.schema.userSettings)
					.set({ accentColor, updatedAt: now })
					.where(eq(db.schema.userSettings.userId, session.user.id));
				return;
			}

			await db.client.insert(db.schema.userSettings).values({
				accentColor,
				createdAt: now,
				id: crypto.randomUUID(),
				updatedAt: now,
				userId: session.user.id,
			});
		}

		return {
			accentColor,
		};
	});
