import { createServerFn } from '@tanstack/react-start';
import { getCookie, setCookie } from '@tanstack/react-start/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getSession } from '~/actions/auth.action';
import { db } from '~/db';

const THEME_COOKIE = 'theme';

const ThemeSchema = z.enum(['system', 'light', 'dark']);
export type Theme = z.infer<typeof ThemeSchema>;

export const getThemePreference = createServerFn({ method: 'GET' }).handler(
	async (): Promise<Theme> => {
		const cookie = getCookie(THEME_COOKIE);
		const parsed = ThemeSchema.safeParse(cookie);
		return parsed.success ? parsed.data : 'system';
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
