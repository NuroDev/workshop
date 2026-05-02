import { Hono } from 'hono';
import { getAuth } from '~/worker/lib/auth/server';

export const authRouter = new Hono<{ Bindings: Env }>();

authRouter.all('/*', (c) => getAuth().handler(c.req.raw));
