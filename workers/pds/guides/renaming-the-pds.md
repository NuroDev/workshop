# Renaming the PDS Hostname

Changing the hostname your PDS serves on (e.g. `nuro.pds.nuro.dev` →
`pds.nuro.dev`) is two independent changes:

1. **Worker side** — make the worker accept the new hostname
2. **DID document side** — update the `#atproto_pds` service endpoint in PLC so
   the network knows where to find your repo

The signing key, repo data, blobs, and DID itself **do not change**. This is
purely a service endpoint update.

## Prerequisites

- The new hostname is on a domain you control and managed by Cloudflare DNS
- Access to a **rotation key** registered in your DID — required to sign the
  PLC operation. Verify with:

    ```sh
    curl -s https://plc.directory/did:plc:<your-did>/log | jq '.[-1].operation.rotationKeys'
    ```

    If you don't control any of the listed rotation keys, **stop** — sort that
    out first or you can't repoint your DID.

## Step 1: Add the new custom domain to the worker

In `cloudflare.config.ts`, add the new hostname to `worker.domains` alongside the old one:

```ts
domains: [HOSTNAME, 'pds.nuro.dev'],
```

Keeping both during the transition prevents in-flight clients from breaking
while the PLC op propagates.

## Step 2: Update the worker env vars

In `cloudflare.config.ts`, change `worker.env.PDS_HOSTNAME`, preserving preview isolation:

```ts
PDS_HOSTNAME: bindings.text(ctx.isPreview ? 'preview.invalid' : 'pds.nuro.dev'),
```

This is what Cirrus uses when issuing service-auth JWTs (the `iss` claim) and
when generating absolute URLs.

## Step 3: Deploy

```sh
pnpm deploy
```

Verify both hostnames respond:

```sh
curl -s https://nuro.pds.nuro.dev/xrpc/_health
curl -s https://pds.nuro.dev/xrpc/_health
```

## Step 4: Update the DID document

Cirrus has no built-in `rename` command. Use `goat`:

```sh
goat account plc update-service \
  --service atproto_pds \
  --endpoint https://pds.nuro.dev
```

This signs a PLC operation locally with your rotation key and submits it to
`plc.directory`. You'll be prompted for the rotation key.

Confirm the change:

```sh
curl -s https://plc.directory/did:plc:<your-did> \
  | jq '.service[] | select(.id == "#atproto_pds")'
```

## Step 5: Wait for AppView cache to refresh

Bluesky's AppView caches DID documents. Expect ~10–30 minutes for clients
hitting the AppView (e.g. the official Bluesky app) to recognise the new
endpoint. Until then, JWTs signed by your worker for the new hostname may be
rejected with `jwt signature does not match jwt issuer`.

The old hostname continues to work because it's the same worker/key, but new
clients resolving your DID fresh will hit the new hostname.

## Step 6: Drop the old hostname

Once you're confident traffic has fully cut over (give it 24–48 hours):

1. Set `HOSTNAME` to `'pds.nuro.dev'` in `cloudflare.config.ts`, restore `worker.domains` to `[HOSTNAME]`, and use `HOSTNAME` for the production `PDS_HOSTNAME` value
2. Redeploy
3. Optionally, remove the old DNS record

## Verification

```sh
pnpm pds status
```

Should show the new hostname under `Endpoint` and all checks passing.

## Notes

- The signing key in your DID's verification method does **not** change — only
  the service endpoint. Existing signed records remain valid.
- If you also want to rotate the signing key, that's a separate PLC op
  (`goat account plc update-key`) and is much riskier — don't bundle it with
  a hostname change.
