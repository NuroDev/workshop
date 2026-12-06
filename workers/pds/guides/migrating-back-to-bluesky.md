# Migrating back to Bluesky's PDS

Cirrus's `pds migrate` command only migrates accounts **into** a Cirrus PDS. To
move back to `bsky.social` (or any other PDS), use the standard atproto tooling.

## Prerequisites

- An invite code for `bsky.social`. Bluesky currently gates account creation
  (including via migration) behind invite codes. Get one before starting.
- The `goat` CLI installed (Bluesky's official Go-based atproto CLI):

    ```sh
    brew install bluesky-social/tap/goat
    # or download a release from https://github.com/bluesky-social/indigo/releases
    ```

- Access to a rotation key registered in your DID document. Check current
  rotation keys with:

    ```sh
    curl -s https://plc.directory/did:plc:<your-did>/log | jq '.[-1].operation.rotationKeys'
    ```

## Migration steps

### 1. Request a service-auth token from your current (Cirrus) PDS

The destination PDS (`bsky.social`) needs proof you control the DID. Cirrus
issues a short-lived service-auth JWT for this:

```sh
goat account migrate-token --pds-host https://nuro.pds.nuro.dev
```

### 2. Create the destination account on bsky.social via migration

```sh
goat account create \
  --pds-host https://bsky.social \
  --invite-code <invite-code> \
  --handle <your-handle> \
  --email <email> \
  --service-auth <token-from-step-1>
```

This creates the account on `bsky.social` in a deactivated state, ready to
receive your data.

### 3. Transfer the repository, blobs, and preferences

```sh
goat account migrate \
  --source-pds https://nuro.pds.nuro.dev \
  --dest-pds https://bsky.social
```

This streams your repo CAR file, downloads and re-uploads every blob, and copies
preferences. The operation is resumable.

### 4. Update the DID document

Point the PLC directory at `bsky.social`'s service endpoint and rotate the
verification method to `bsky.social`'s signing key:

```sh
goat account plc update --pds-host https://bsky.social
```

You will be emailed a confirmation token to authorise the PLC operation.

### 5. Activate on bsky.social, deactivate on Cirrus

```sh
goat account activate --pds-host https://bsky.social
goat account deactivate --pds-host https://nuro.pds.nuro.dev
```

### 6. Verify

- Log into the official Bluesky app with the default `bsky.social` provider
- Check `https://plc.directory/did:plc:<your-did>` shows the bsky.social
  endpoint and verification method
- Confirm posts and follows are intact

## After migration

Options for the now-empty Cirrus worker:

- **Delete it**: run `cf workers delete <worker-id>` and remove the R2 bucket to free billing
- **Keep it idle**: Workers and Durable Objects only bill on requests, so it costs effectively
  nothing to leave dormant as a fallback

## Rollback

If anything fails before step 5, your Cirrus PDS is still active and the DID
still points at it, so you can abandon the bsky.social attempt. After
step 4 completes, rolling back means migrating back to Cirrus from scratch.

## References

- [Bluesky account migration guide](https://atproto.com/guides/account-migration)
- [`goat` CLI source](https://github.com/bluesky-social/indigo/tree/main/cmd/goat)
