import { noSchemaOutsideConstructor } from '#/oxlint/rules/cloudflare/durable-objects/no-schema-outside-constructor.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run(
	'cloudflare/durable-objects/no-schema-outside-constructor',
	noSchemaOutsideConstructor,
	{
		invalid: [
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						send(text) {
							this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS messages (text TEXT)');
							this.ctx.storage.sql.exec('INSERT INTO messages (text) VALUES (?)', text);
						}
					}
				`,
				errors: [
					{
						messageId: 'noSchemaOutsideConstructor',
					},
				],
				name: 'a table created in a request',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							this.load();
						}
						migrate() {
							this.ctx.storage.sql.exec(\`ALTER TABLE messages ADD COLUMN at INTEGER\`);
						}
					}
				`,
				errors: [
					{
						messageId: 'noSchemaOutsideConstructor',
					},
				],
				name: 'a method that the constructor does not call',
			},
			{
				code: dedent /* javascript */ `
					class Lobby extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							this.migrate();
						}
					}
					class Chat extends DurableObject {
						migrate() {
							this.ctx.storage.sql.exec('DROP INDEX idx_at');
						}
					}
				`,
				errors: [
					{
						messageId: 'noSchemaOutsideConstructor',
					},
				],
				name: 'a method with the name of one that another class calls',
			},
			{
				code: dedent /* javascript */ `
					function migrate(ctx) {
						ctx.storage.sql.exec('create index idx_at on messages (at)');
					}
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							this[name]();
							this['setup']();
						}
						name() {
							this.ctx.storage.sql.exec('CREATE TABLE t (a)');
						}
						['setup']() {
							this.ctx.storage.sql.exec('CREATE TABLE u (a)');
						}
					}
				`,
				errors: 3,
				name: 'a function outside a class, and methods called through a computed key',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							this.seed();
						}
						'seed'() {
							this.ctx.storage.sql.exec('CREATE TABLE t (a)');
						}
					}
				`,
				errors: [
					{
						messageId: 'noSchemaOutsideConstructor',
					},
				],
				name: 'a method named with a string, which the rule does not match to its call',
			},
		],
		valid: [
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void ctx.blockConcurrencyWhile(async () => {
								ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS messages (text TEXT)');
							});
						}
					}
				`,
				name: 'a table created in the constructor',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						constructor(ctx, env) {
							super(ctx, env);
							void ctx.blockConcurrencyWhile(async () => {
								await this.migrate();
							});
						}
						async migrate() {
							this.ctx.storage.sql.exec('CREATE INDEX IF NOT EXISTS idx_at ON messages (at)');
						}
					}
				`,
				name: 'a method that the constructor calls',
			},
			{
				code: dedent /* typescript */ `
					class Chat extends DurableObject {
						constructor(ctx: DurableObjectState, env: Env) {
							super(ctx, env);
							this.#migrate();
						}
						#migrate(): void {
							this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS messages (text TEXT)');
						}
					}
				`,
				filename: 'chat.ts',
				name: 'a private method that the constructor calls',
			},
			{
				code: dedent /* javascript */ `
					class Chat extends DurableObject {
						send(text) {
							this.ctx.storage.sql.exec('INSERT INTO messages (text) VALUES (?)', text);
							this.ctx.storage.sql.exec(query);
							this.ctx.sql.exec('CREATE TABLE t (a)');
							this.helper();
						}
					}
				`,
				name: 'SQL that changes no schema, and calls that run no SQL',
			},
		],
	},
);
