# Contributing

Pull requests from forks are welcome.

## Checks

A pull request needs a green `local-gate` status before it can merge. GitHub
Actions is off for this repository: a maintainer runs the check on our own
machines and posts the result, so a new pull request waits without one at first.
There is nothing you need to do to start it.

It runs what you can run yourself, with Node 22 and the pnpm version in
`package.json`:

```sh
node scripts/validate-entityctl-spec.mjs
pnpm install --frozen-lockfile
pnpm --filter @profullstack/sh1pt-core --filter @profullstack/sh1pt-actions-fleet-core --filter @profullstack/sh1pt-policy --filter @profullstack/sh1pt-agent-provider-shared --filter @profullstack/sh1pt-action-packs build
CI=true pnpm test
```

It also scans the changed files for credentials.
