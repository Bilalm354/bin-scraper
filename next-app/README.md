# Bin Day — Next.js App

See the root [README.md](../README.md) for architecture, safety guardrails, multi-council worker setup, and deployment instructions.

## Common Scripts

```bash
yarn dev              # Start Next.js dev server
yarn typecheck        # Run tsc --noEmit
yarn lint             # Run ESLint
yarn test             # Run Jest unit tests
yarn build            # Production Next.js build
yarn sync:schedules   # Sync upcoming bin collections (no SMS sent)
yarn users:backfill   # Dry-run backfill for councilSlug/addressKey/manageToken
```
