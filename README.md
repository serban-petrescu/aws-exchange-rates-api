# Exchange rates API

CDK stack that polls the National Bank of Romania (BNR) daily reference rates into DynamoDB and serves them through an
API Gateway endpoint (API key required): `GET /dates/{date}/rates?from=RON&to=EUR`.

## Commands

- `pnpm typecheck` / `pnpm lint` / `pnpm format`
- `pnpm cdk diff` / `pnpm cdk deploy`

Deployment runs automatically on push to `master`.

## Backfilling

The poller accepts an optional `url` (must be under `https://curs.bnr.ro/`). BNR publishes yearly files, e.g.:

```sh
aws lambda invoke --function-name <poller> --cli-binary-format raw-in-base64-out \
    --payload '{"url":"https://curs.bnr.ro/files/xml/years/nbrfxrates2026.xml"}' out.json
```
