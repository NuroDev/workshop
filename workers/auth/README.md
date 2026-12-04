# Auth Worker

A spike of an OpenID Connect provider on Cloudflare Workers: [Better Auth](https://better-auth.com/)'s [OAuth 2.1 provider](https://better-auth.com/docs/plugins/oauth-provider), passkey sign-in, and D1. It exists to answer one question: does Better Auth pass the OpenID Foundation conformance suite well enough to build on?

## What it serves

| Path                                | Purpose                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| `/.well-known/openid-configuration` | OpenID Connect discovery                                                        |
| `/api/auth/jwks`                    | RS256 signing keys                                                              |
| `/api/auth/oauth2/authorize`        | Authorization code flow, S256 PKCE                                              |
| `/api/auth/oauth2/token`            | Token endpoint (`client_secret_basic`, `client_secret_post`, `private_key_jwt`) |
| `/api/auth/oauth2/userinfo`         | UserInfo                                                                        |
| `/sign-in`, `/consent`, `/account`  | Passkey sign-in, consent, and passkey enrolment                                 |

The issuer is `BETTER_AUTH_URL`. There is no sign-up or admin UI yet: users and clients come from the test-only paths below.

## Local development

```bash
cp workers/auth/.env.example workers/auth/.env   # then set BETTER_AUTH_SECRET
pnpm --filter @workers/auth db:migrate:local
pnpm --filter @workers/auth dev
```

Set `AUTH_TEST_SIGN_IN="true"` in `.env` to get the test-only paths:

- a **Test sign-in** button on `/sign-in` that signs in `conformance@example.test` without a passkey;
- `POST /test/clients`, which registers an OAuth client owned by that user and returns its credentials.

Both exist only when the flag is set **and** the issuer is `localhost`, `127.0.0.1`, or a `*.localhost` host. `cloudflare.config.ts` declares the flag only in `development` mode, so production and preview builds cannot bind it.

## Conformance testing

[`conformance/`](conformance/) runs the [OpenID conformance suite](https://gitlab.com/openid/conformance-suite) in Docker against `vp dev`. Caddy terminates TLS for `https://auth.localhost` inside the suite's Docker network, because the suite requires HTTPS endpoints.

1. Clone the suite next to this repository and start it with the proxy:

    ```bash
    git clone --depth 1 https://gitlab.com/openid/conformance-suite.git
    cd conformance-suite
    AUTH_CONFORMANCE_DIR=<repo>/workers/auth/conformance \
     docker compose -f docker-compose-prebuilt.yml -f <repo>/workers/auth/conformance/compose.yml up -d
    ```

2. Set `BETTER_AUTH_URL="https://auth.localhost"` and `AUTH_TEST_SIGN_IN="true"` in `.env`, then start the dev server on IPv4 loopback, which Docker Desktop's `host.docker.internal` reaches:

    ```bash
    pnpm --filter @workers/auth exec vp dev --host 127.0.0.1 --port 5173
    ```

3. Register the conformance clients and write the plan configuration:

    ```bash
    node workers/auth/conformance/prepare.ts > /tmp/auth-conformance.json
    ```

4. Run the plans with the suite's runner (`pip install -r scripts/requirements.txt` first):

    ```bash
    CONFORMANCE_SERVER=https://localhost.emobix.co.uk:8443/ CONFORMANCE_DEV_MODE=1 \
      python3 scripts/run-test-plan.py --export-dir results --no-parallel \
      oidcc-config-certification-test-plan /tmp/auth-conformance.json \
      'oidcc-basic-certification-test-plan[server_metadata=discovery][client_registration=static_client]' /tmp/auth-conformance.json
    ```

The Basic OP profile sends no PKCE, so `prepare.ts` registers its clients with `require_pkce: false`. Real clients keep the default. Four Basic OP modules end in `REVIEW` by design: the suite stores a snapshot of the second login page (`prompt=login`, `max_age=1`) or the error page for a human to check.
