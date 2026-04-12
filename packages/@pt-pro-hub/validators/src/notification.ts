import { z } from 'zod';

export const CreateNotificationSchema = z.object({
	body: z.string().max(1000).optional(),
	referenceId: z.string().min(1).optional(),
	title: z.string().min(1).max(255),
	type: z.enum([
		'check_in_due',
		'habit_reminder',
		'message_received',
		'payment_received',
		'session_booked',
		'session_cancelled',
		'session_reminder',
		'session_updated',
	]),
	userId: z.string().min(1),
});

export const NotificationIdParamSchema = z.object({
	id: z.string().min(1),
});

export const ListNotificationsQuerySchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(25),
	unreadOnly: z.coerce.boolean().optional(),
});
