---
title: A new year, a new home
description: It's been a while since I gave this place a nice lick of paint so I though I'd try something new.
icon: 'Sprout'
publishedAt: 2024-01-03
lastModifiedAt: 2024-01-03
---

# Hello World

Foo bar

## Code

```astro title="Name.astro"
---
export interface Props {
	name?: string;
}

const { name = "world" } = Astro.props;
---

<h1>Hello {name}</h1>
```

```rs title="src/main.rs"
fn main() {
	println!("Hello, world!");
}
```

```ts title="src/index.ts"
import { Hono } from 'hono';

const app = new Hono();

app.get('/', (c) => {
	return c.json({
		ok: true
	})
});

export default {
	fetch: app.fetch,
	port: 3000,
}
```


```ts title="ronin.ts"
import { batch, create } from 'ronin';

const [account, session] = await batch(() => [
  set.account({
    with: { id: '1234' },
    to: { emailVerified: true }
  }),
  create.session.with({
    account: { id: '1234' }
  })
]);
```

```tsx title="app.tsx"
export function App () {
	return (
		<div>
			<h1>Hello World</h1>
		</div>
	)
}
```
