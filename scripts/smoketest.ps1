<#
.SYNOPSIS
  End-to-end smoketest of the kit: scaffolds a fresh project and runs every check on it.

.DESCRIPTION
  Runs the hook tests of the kit, scaffolds a throwaway project with new-project.ps1, then runs the
  backend checks, web/token checks, the prod-like Docker stack with Playwright e2e, and Helm
  lint/render/kubeconform (via Docker). Prints a summary table and exits non-zero when a check fails.

.EXAMPLE
  .\scripts\smoketest.ps1                      # scaffolds C:\Projects\sdlc-smoketest (mobile: expo)
.EXAMPLE
  .\scripts\smoketest.ps1 -Mobile none -Keep   # keep the project and containers afterwards
#>
[CmdletBinding()]
param(
  [string]$Path = "C:\Projects\sdlc-smoketest",
  [ValidateSet("expo", "capacitor", "none")][string]$Mobile = "expo",
  [switch]$Keep
)

$ErrorActionPreference = "Stop"
$KitRoot = Split-Path -Parent $PSScriptRoot
$results = New-Object System.Collections.Generic.List[object]

function Invoke-Check([string]$Name, [string]$WorkDir, [scriptblock]$Command) {
  Push-Location $WorkDir
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  $started = Get-Date
  try {
    $output = & $Command 2>&1 | ForEach-Object { "$_" }
    $ok = ($LASTEXITCODE -eq 0 -or $null -eq $LASTEXITCODE)
  } catch {
    $output = @("$_"); $ok = $false
  } finally {
    $ErrorActionPreference = $previous
    Pop-Location
  }
  $seconds = [int]((Get-Date) - $started).TotalSeconds
  $results.Add([pscustomobject]@{ Check = $Name; Result = $(if ($ok) { "PASS" } else { "FAIL" }); Seconds = $seconds })
  $color = "Green"; if (-not $ok) { $color = "Red" }
  Write-Host ("[{0}] {1} ({2}s)" -f $(if ($ok) { "PASS" } else { "FAIL" }), $Name, $seconds) -ForegroundColor $color
  if (-not $ok) { $output | Select-Object -Last 25 | ForEach-Object { Write-Host "    $_" } }
}

function Stop-Stack([string]$ProjectPath) {
  if (-not (Test-Path (Join-Path $ProjectPath "compose.yaml"))) { return }
  Push-Location $ProjectPath
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try { docker compose --profile prod-like down -v 2>&1 | Out-Null } finally { $ErrorActionPreference = $previous; Pop-Location }
}

# 1. kit itself
Invoke-Check "kit: hook tests" $KitRoot { node --test "plugins/sdlc/hooks/tests/*.test.mjs" }

# 2. scaffold
if (Test-Path $Path) {
  Stop-Stack $Path
  Remove-Item -LiteralPath $Path -Recurse -Force
}
Invoke-Check "scaffold ($Mobile)" $KitRoot { & (Join-Path $KitRoot "scripts\new-project.ps1") -Name "SDLC Smoketest" -Path $Path -Mobile $Mobile }
if ($results[$results.Count - 1].Result -eq "FAIL") { throw "Scaffold failed; see output above." }
$backend = Join-Path $Path "backend"
$web = Join-Path $Path "apps\web"

# 3. backend
Invoke-Check "backend: pytest + coverage" $backend { uv run pytest }
Invoke-Check "backend: ruff check" $backend { uv run ruff check . }
Invoke-Check "backend: ruff format" $backend { uv run ruff format --check . }
Invoke-Check "backend: pyright strict" $backend { uv run pyright }
Invoke-Check "backend: bandit" $backend { uv run bandit -q -c pyproject.toml -r app }
Invoke-Check "backend: vulture" $backend { uv run vulture }
Invoke-Check "backend: xenon" $backend { uv run xenon --max-absolute B --max-modules A --max-average A app }
Invoke-Check "backend: deptry" $backend { uv run deptry . }
Invoke-Check "backend: pip-audit" $backend { uv run pip-audit }

# 4. web + tokens
Invoke-Check "tokens: contrast tests" (Join-Path $Path "packages\tokens") { node --test }
Invoke-Check "tokens: generated files current" $Path { node packages/tokens/build.mjs --check }
Invoke-Check "web: typecheck" $web { pnpm typecheck }
Invoke-Check "web: eslint" $web { pnpm lint }
Invoke-Check "web: vitest + axe + coverage" $web { pnpm test }
Invoke-Check "web: vite build" $web { pnpm build }
Invoke-Check "workspace: knip" $Path { pnpm knip }
Invoke-Check "workspace: audit (accepted risks time-boxed + scoped)" $Path { pnpm run audit }
if ($Mobile -eq "expo") {
  Invoke-Check "mobile: expo typecheck" (Join-Path $Path "apps\mobile") { pnpm exec tsc --noEmit }
  Invoke-Check "mobile: expo-doctor" (Join-Path $Path "apps\mobile") { pnpm dlx expo-doctor }
  Invoke-Check "mobile: build-time packages absent from app bundle" $Path { pnpm run check:mobile-bundle }
}

# 4b. commit-level hooks exactly as a developer gets them (semgrep and gitleaks run in Docker)
$env:SKIP = "no-commit-to-branch"
Invoke-Check "pre-commit: all hooks on all files" $Path { pre-commit run --all-files }
Remove-Item Env:SKIP

# 5. containers + e2e
$envFile = Get-Content (Join-Path $Path ".env")
$webPort = ($envFile | Select-String "^WEB_PORT=(\d+)").Matches[0].Groups[1].Value
Invoke-Check "docker: prod-like build + healthy" $Path { docker compose --profile prod-like up -d --build --wait }
Invoke-Check "docker: hadolint" $Path { Get-Content backend/Dockerfile -Raw | docker run --rm -i hadolint/hadolint:v2.15.1; if ($LASTEXITCODE -eq 0) { Get-Content apps/web/Dockerfile -Raw | docker run --rm -i hadolint/hadolint:v2.15.1 } }
Invoke-Check "e2e: playwright install" $web { pnpm exec playwright install chromium }
$env:E2E_BASE_URL = "http://127.0.0.1:$webPort"
Invoke-Check "e2e: playwright (3 viewports + axe + headers)" $web { pnpm exec playwright test }
Remove-Item Env:E2E_BASE_URL

# 6. helm (via Docker, no local helm needed)
$deploy = (Join-Path $Path "deploy") -replace "\\", "/"
Invoke-Check "helm: lint --strict" $Path { docker run --rm -v "${deploy}:/deploy" alpine/helm:3.19.0 lint --strict /deploy/charts/app -f /deploy/envs/local/values.yaml }
Invoke-Check "helm: render + kubeconform" $Path {
  $rendered = docker run --rm -v "${deploy}:/deploy" alpine/helm:3.19.0 template app /deploy/charts/app -f /deploy/envs/local/values.yaml
  if ($LASTEXITCODE -eq 0) { $rendered | docker run --rm -i ghcr.io/yannh/kubeconform:v0.8.0-alpine -strict -summary - }
}

if (-not $Keep) { Stop-Stack $Path }

Write-Host ""
$results | Format-Table -AutoSize | Out-String | Write-Host
$failed = @($results | Where-Object { $_.Result -eq "FAIL" }).Count
if ($failed -gt 0) { Write-Host "$failed check(s) failed." -ForegroundColor Red; exit 1 }
Write-Host "All $($results.Count) checks passed." -ForegroundColor Green
