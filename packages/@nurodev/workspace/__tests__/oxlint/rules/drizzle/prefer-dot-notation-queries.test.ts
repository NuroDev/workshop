import { preferDotNotationQueries } from '#/oxlint/rules/drizzle/prefer-dot-notation-queries.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('drizzle/prefer-dot-notation-queries', preferDotNotationQueries, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const all = await db.select().from(users);
				const one = await db
					.select()
					.from(users)
					.where(eq(users.id, id))
					.orderBy(users.createdAt)
					.limit(1)
					.offset(0);
				const row = db.select().from(schema.posts).where(eq(schema.posts.id, id)).get();
			`,
			errors: [
				{
					data: {
						table: 'users',
					},
					messageId: 'preferDotNotationQueries',
				},
				{
					data: {
						table: 'users',
					},
					messageId: 'preferDotNotationQueries',
				},
				{
					data: {
						table: 'schema.posts',
					},
					messageId: 'preferDotNotationQueries',
				},
			],
			name: 'selects that a relational query can express',
		},
		{
			code: dedent /* javascript */ `
				const query = db.select().from(users).where(active);
				const rows = tx.select().from(users).all();
				const where = db.select().from(users).where;
			`,
			errors: [
				{
					data: {
						table: 'users',
					},
					messageId: 'preferDotNotationQueries',
				},
				{
					data: {
						table: 'users',
					},
					messageId: 'preferDotNotationQueries',
				},
				{
					data: {
						table: 'users',
					},
					messageId: 'preferDotNotationQueries',
				},
			],
			name: 'a query kept in a variable, a transaction, and a method read without a call',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const users = await db.query.users.findMany({ where: { active: true } });
				const names = await db.select({ name: users.name }).from(users);
				const unique = await db.selectDistinct().from(users);
				const joined = await db
					.select()
					.from(users)
					.leftJoin(posts, eq(posts.authorId, users.id));
				const counts = await db.select().from(users).groupBy(users.role);
				const dynamic = db.select().from(users).$dynamic();
				const computed = db.select().from(users)[method]();
			`,
			name: 'selects that a relational query cannot express',
		},
		{
			code: dedent /* javascript */ `
				const raw = await knex.select().from('users');
				const sub = db.select().from(db.select().from(users).as('sub'));
				const other = builder.from(users);
				const nothing = db.select().from();
			`,
			name: 'a string table, a subquery, and other calls',
		},
	],
});
