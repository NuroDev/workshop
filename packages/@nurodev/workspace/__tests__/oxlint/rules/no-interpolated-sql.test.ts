import { noInterpolatedSql } from '#/oxlint/rules/no-interpolated-sql.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('no-interpolated-sql', noInterpolatedSql, {
	invalid: [
		{
			code: dedent /* javascript */ `
				this.ctx.storage.sql.exec(\`SELECT * FROM users WHERE id = \${id}\`);
				db.prepare(\`select name
					from users
					where email = '\${email}'\`);
				env.DB.exec(\`INSERT INTO users (name) VALUES ('\${name}')\`);
				env.DB.exec(\`insert or replace into users (name) values ('\${name}')\`);
				env.DB.exec(\`UPDATE users SET name = '\${name}' WHERE id = \${id}\`);
				env.DB.exec(\`DELETE FROM users WHERE id = \${id}\`);
				env.DB.exec(\`REPLACE INTO users (id) VALUES (\${id})\`);
				env.DB.exec(\`WITH recent AS (SELECT * FROM posts WHERE at > \${since}) SELECT * FROM recent\`);
			`,
			errors: 8,
			name: 'each kind of statement built in a template',
		},
		{
			code: dedent /* javascript */ `
				db.exec('SELECT * FROM users WHERE id = ' + id);
				db.exec('DELETE FROM ' + 'users WHERE id = ' + id + ' LIMIT 1');
				db.exec("UPDATE users SET name = '" + name + "'");
			`,
			errors: 3,
			name: 'statements built by concatenation',
		},
		{
			code: dedent /* javascript */ `
				db.exec(sql.raw(\`SELECT * FROM users WHERE id = \${id}\`));
				db.exec(dedent\`SELECT * FROM users WHERE id = \${id}\`);
				db.exec(query.sql\`SELECT * FROM users WHERE id = \${id}\`);
			`,
			errors: 3,
			name: 'a raw template, and templates with another tag',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				this.ctx.storage.sql.exec('SELECT * FROM users WHERE id = ?', id);
				db.select().from(users).where(sql\`\${users.id} = \${id}\`);
				db.run(sql\`SELECT * FROM users WHERE id = \${id}\`);
				db.exec(\`SELECT * FROM users\`);
				db.exec('SELECT * FROM ' + 'users');
			`,
			name: 'parameters, the `sql` tag, and text without values',
		},
		{
			code: dedent /* javascript */ `
				db.exec(\`CREATE TABLE IF NOT EXISTS \${table} (id INTEGER PRIMARY KEY)\`);
				db.exec(\`DROP INDEX \${index}\`);
			`,
			name: 'a schema change, which cannot take a parameter',
		},
		{
			code: dedent /* javascript */ `
				const message = \`Update your profile, \${name}\`;
				const note = \`\\\`Ok\\\` with the response for \${url}\`;
				const label = \`Select \${count} items\`;
				const greeting = 'Delete ' + count + ' files';
				const total = price + tax;
				const discount = price - 'SELECT * FROM users WHERE id = ';
				const sum = 1 + count;
				const path = \`/users/\${id}\`;
			`,
			name: 'prose and other text with values',
		},
	],
});
