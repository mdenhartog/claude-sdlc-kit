# CI and the Node.js LTS line

Put the checks in npm scripts so the developer machine, Bitbucket and GitHub run the same lines:

```json
{
  "scripts": {
    "lint": "eslint --max-warnings=0 .",
    "check:node": "node scripts/check-node-version.mjs",
    "check": "npm run check:node && npm run lint && npm test"
  }
}
```

## Bitbucket Pipelines

```yaml
image: node:26-alpine   # same major as .nvmrc
pipelines:
  default:
    - step:
        name: Check
        caches: [node]
        script:
          - npm ci --ignore-scripts
          - npm run check:node
          - npx eslint --max-warnings=0 .
          - npx eslint --prune-suppressions
          - git diff --exit-code eslint-suppressions.json || (echo "Commit the pruned eslint-suppressions.json" && exit 1)
          - npm test
          - npx knip
          - npx jscpd --threshold 3 .
          - npm audit --omit=dev --audit-level=high
          - npm audit signatures
  custom:
    nightly-audit:      # schedule it in Repository settings > Schedules
      - step:
          script:
            - npm ci --ignore-scripts
            - npm audit --audit-level=high
```

Skip the suppressions lines when the project has no `eslint-suppressions.json`.

## GitHub Actions

```yaml
jobs:
  check:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node: ['26', '24']   # Active LTS and the Maintenance line still supported
    steps:
      - uses: actions/checkout@<commit-sha>        # pin actions by commit
      - uses: actions/setup-node@<commit-sha>
        with: { node-version: '${{ matrix.node }}', cache: npm }
      - run: npm ci --ignore-scripts
      - run: npm run check
      - run: npm audit --omit=dev --audit-level=high
      - run: npm audit signatures
```

## Notes on the npm steps

- `npm audit signatures` runs after `npm ci` and needs the public registry (or a mirror that serves its signing keys). Invalid signatures always fail. Packages without signatures (private registry) are listed in an ADR; the job fails on anything else.
- `npm audit --omit=dev` blocks on production dependencies; the nightly job audits all of them, because new advisories appear without a commit. A registry outage gets one retry, then fails.
- Never run `npm audit signatures` inside the Docker build; image rules are in guardrail-docker.

## Keeping one Node major

`scripts/check-node-version.mjs`:

```js
import { readFileSync, existsSync } from 'node:fs';

const major = readFileSync('.nvmrc', 'utf8').trim().replace(/^v/, '').split('.')[0];
const problems = [];
const engines = JSON.parse(readFileSync('package.json', 'utf8')).engines?.node ?? '';
if (!engines.includes(`^${major}`) && !engines.includes(`>=${major}`)) problems.push(`engines.node "${engines}" does not allow Node ${major}`);
if (existsSync('Dockerfile')) {
  for (const [, tag] of readFileSync('Dockerfile', 'utf8').matchAll(/^FROM\s+node:(\S+)/gim)) {
    if (tag.split(/[.-]/)[0] !== major) problems.push(`Dockerfile uses node:${tag}, .nvmrc says ${major}`);
  }
}
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; } else console.log(`Node ${major} everywhere`);
```

## Renovate

```json
{
  "packageRules": [
    {
      "matchDepNames": ["node"],
      "matchDatasources": ["docker", "node-version"],
      "allowedVersions": "/^(24|26)(\\.|$)/",
      "ignoreUnstable": true
    }
  ]
}
```

Widen `allowedVersions` when the next line becomes LTS (see the release schedule). Dependabot cannot limit majors this way: ignore `version-update:semver-major` for node and move the major by hand.
