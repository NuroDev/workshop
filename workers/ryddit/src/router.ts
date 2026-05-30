import { createApp } from '~/utils/hono';

export const app = createApp().get('/', (c) => c.text('OK'));
