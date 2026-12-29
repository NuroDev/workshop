# @workers/site

The gateway of the personal website at [nuro.dev](https://nuro.dev). The website can have several designs, and each design is a Worker of its own. The gateway holds the domain, and forwards each request to one design over a service binding. It renders no page itself.

| Design              | Worker                            |
| ------------------- | --------------------------------- |
| `classic` (default) | [`site-classic`](../site-classic) |

## Setup

```bash
pnpm install
```

The Worker has no secrets.

## How a request is routed

The gateway uses the first row that matches.

| Request                                            | Answer                                                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `/design/<name>`, when a design has that name      | Saves the design in the `design` cookie for a year, then redirects to the page the visitor left.  |
| `/design/<name>`, when no design has that name     | `404`                                                                                             |
| `/_design/<name>/...`, when a design has that name | The asset, from the design in the path. The cookie does not matter.                               |
| Any other path                                     | The answer of the design in the cookie. Without a valid cookie, the answer of the default design. |

The redirect goes to `/` when the visitor did not come from a page of the site.

When a design does not answer, the gateway logs the error and answers `502`.

## Add a design

1. Create the Worker of the design in `workers/site-<name>`.
2. Add the design to `DESIGNS` in `src/designs.ts`, with a name for its service binding.
3. Add that binding to `cloudflare.config.ts`. The typecheck fails until you do.
4. In `astro.config.ts` of the design, set `build.assets` to `_design/<name>`. The gateway routes a request for an asset by this path.
5. Add the folder of the design to `scripts/preview.ts` and `__tests__/site.test.ts`. Give the design a test that finds an asset of a page under `/_design/<name>/`, as `site-classic` has. It fails when the design builds its assets somewhere else.
6. Add the build of the design to `task:preview`, `task:test`, and `task:test:coverage` in `vite.config.ts`.

A design must not define a route under `/design/` or `/_design/`. Both belong to the gateway.

## Local preview

The gateway has no dev server. A dev server of the gateway answers the requests that a design's dev server needs, so the scripts of a page fail to load.

To see the website as it runs in production, build it and serve it with the gateway in front of every design.

```bash
pnpm preview
```

The command prints the URL, which has a new port each time. It serves the built Workers, so run it again after a change. The Music widget stays idle, because the Discord gateway is off.

To see a change to a design at once, run the dev server of that design instead, such as `pnpm dev` in [`workers/site-classic`](../site-classic).

## Tests

```bash
pnpm test
```

The tests of the routes use two stub designs. The other tests start the built gateway in front of the built `site-classic` with `@cloudflare/test-server`, and send it requests.

## Operations

- Deploy the Worker of a design before the gateway. The deploy of the gateway fails when a service binding names a Worker that does not exist.
- Before you remove a design, deploy the gateway without it. Then delete the Worker of the design.
- A Preview of the gateway calls the deployed designs, never their Previews. To check a change to a design, open the Preview of that design.
