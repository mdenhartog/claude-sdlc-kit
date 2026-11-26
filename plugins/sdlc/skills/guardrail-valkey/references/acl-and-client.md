# ACL template, client options, health check, error serialiser and Semgrep rules

## ACL template

One template renders every target. Placeholders: `{{APP_HASH}}` and `{{HEALTH_HASH}}` (SHA-256 hex of passwords of at least 32 random bytes), `{{PREFIX}}` (`app:` or `test:<run>:`). The commands are an example for an adapter that only reads, writes with TTL and deletes.

```text
user default off
user app on #{{APP_HASH}} resetchannels ~{{PREFIX}}* -@all +get +set +del +pexpire +pttl +exists +ping +hello +client|setname +client|setinfo
user health on #{{HEALTH_HASH}} resetchannels -@all +ping +hello
```

- **Local Docker**: rendered to `users.acl` (a secret, gitignored) and loaded with `--aclfile`; users are then defined only in that file, not with `user` lines in `valkey.conf`.
- **CI service container** (starts with the default user open; Bitbucket cannot pass arguments): a fail-fast setup step, before any test:
  1. `ACL SETUSER setup on >{{SETUP_PASSWORD}} +@all ~*` (over the still-open default user);
  2. as `setup`: `ACL SETUSER` for each template line except `default`, `CONFIG SET save ""`, `CONFIG SET appendonly no`, `CONFIG SET maxmemory …`;
  3. as `setup`: `ACL SETUSER default off`, then `ACL DELUSER setup` (the integration tests that read `CONFIG GET save` run before this deletion, or the step leaves a read-only check user).
- **ElastiCache**: each template line becomes the access string of an RBAC user in a user group (no `ACL SETUSER` there); the group's `default` user gets an access string without rights (`off -@all`); passwords are stored by the service; all of it as infrastructure code.

## Compose health check

`valkey-cli` needs the health user's password; keep it out of the process list by reading it from the secret file inside the container:

```yaml
healthcheck:
  test: ["CMD-SHELL", "REDISCLI_AUTH=\"$(cat /run/secrets/valkey_health)\" valkey-cli --user health ping | grep -q PONG"]
  interval: 5s
  timeout: 2s
  retries: 10
```

## Client options (iovalkey)

```js
const Valkey = require('iovalkey');

const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);

function createClient(cfg) {
  if (!cfg.tls && !LOOPBACK.has(cfg.host)) throw new Error('cache TLS is required for a non-loopback host');
  return new Valkey({
    host: cfg.host,
    port: cfg.port,
    username: cfg.username,
    password: cfg.password, // read from a secret file by the settings module
    tls: cfg.tls ? { servername: cfg.host, ca: cfg.ca, rejectUnauthorized: true } : undefined,
    connectTimeout: 2000,
    commandTimeout: 750,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    enableReadyCheck: false, // the ready check sends INFO, which the ACL denies
    retryStrategy: times => Math.min(times * 200, 5000),
    reconnectOnError: err => err.message.startsWith('READONLY'),
    lazyConnect: true, // the adapter awaits client.connect() at start; a failure means "cache off"
  });
}
```

## Error serialiser

iovalkey reply errors carry `err.command = { name, args }`; `args` holds keys and values, and `NOPERM` messages name keys.

```js
function safeValkeyError(err) {
  return { name: err?.name ?? 'Error', command: err?.command?.name };
}
```

## Semgrep rules (scope `paths.include` to the adapter folder)

```yaml
rules:
  - id: valkey-write-without-ttl
    languages: [javascript, typescript]
    severity: ERROR
    message: every cache write sends PX (setWithTtl)
    pattern-either:
      - patterns:
          - pattern: $R.set($K, $V, ...)
          - pattern-not: $R.set($K, $V, "PX", ...)
          - pattern-not: $R.set($K, $V, "EX", ...)
      - pattern: $R.setnx(...)
      - pattern: $R.mset(...)
      - pattern: $R.set($K, $V, "KEEPTTL", ...)
  - id: valkey-forbidden-command
    languages: [javascript, typescript]
    severity: ERROR
    message: command not allowed from application code
    pattern-either:
      - pattern: $R.keys(...)
      - pattern: $R.flushall(...)
      - pattern: $R.flushdb(...)
      - pattern: $R.eval(...)
      - pattern: $R.evalsha(...)
      - pattern: $R.monitor(...)
      - pattern: $R.dump(...)
      - patterns:
          - pattern-either:
              - pattern: $R.call($CMD, ...)
              - pattern: $R.sendCommand($CMD, ...)
          - metavariable-regex: { metavariable: $CMD, regex: "(?i)['\"](keys|flushall|flushdb|debug|config|dump|monitor|eval|evalsha|function|script)['\"]" }
```

Outside the adapter, a `paths.exclude` rule rejects `require('iovalkey')` and `import … from 'iovalkey'`.
