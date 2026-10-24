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
.EXAMPLE
  .\scripts\smoketest.ps1 -NoGxp               # skip the GAMP 5 validation track
#>
[CmdletBinding()]
param(
  [string]$Path = "C:\Projects\sdlc-smoketest",
  [ValidateSet("expo", "capacitor", "none")][string]$Mobile = "expo",
  [switch]$NoGxp,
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
Invoke-Check "kit: plugin manifest valid" $KitRoot { claude plugin validate plugins/sdlc }
Invoke-Check "kit: manual builds from the kit sources" $KitRoot { node scripts/build-manual.mjs }

# 2. scaffold
if (Test-Path $Path) {
  Stop-Stack $Path
  Remove-Item -LiteralPath $Path -Recurse -Force
}
$gxpLabel = "gxp"; if ($NoGxp) { $gxpLabel = "no gxp" }
Invoke-Check "scaffold ($Mobile, $gxpLabel)" $KitRoot { & (Join-Path $KitRoot "scripts\new-project.ps1") -Name "SDLC Smoketest" -Path $Path -Mobile $Mobile -Gxp:(-not $NoGxp) }
if ($results[$results.Count - 1].Result -eq "FAIL") { throw "Scaffold failed; see output above." }
$backend = Join-Path $Path "backend"
Invoke-Check "claude settings: valid JSON, pinned plugins, Claude HUD" $Path {
  $settings = Get-Content (Join-Path $Path ".claude\settings.json") -Raw | ConvertFrom-Json
  $markets = $settings.extraKnownMarketplaces
  $ok = ($settings.enabledPlugins.'claude-hud@claude-hud' -eq $true) -and ($markets.'claude-hud'.source.ref -eq "v0.13.0") -and ($markets.'superpowers-dev'.source.ref -eq "v7.0.1") -and ($settings.enabledPlugins.'sdlc@claude-sdlc-kit' -eq $true)
  if ($ok) { $global:LASTEXITCODE = 0 } else { $global:LASTEXITCODE = 1 }
}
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
if (-not $NoGxp) {
  Invoke-Check "gxp: scenario check (traceability, rigour, automation)" $Path { pnpm gxp:check }
  $env:GXP_EXECUTED_BY = "smoketest"
  Invoke-Check "gxp: evidence run (playwright, desktop + mobile)" $web { pnpm e2e:gxp }
  Remove-Item Env:GXP_EXECUTED_BY
  Invoke-Check "gxp: build validation package" $Path { pnpm gxp:package }
  $runId = (Get-Content (Join-Path $Path "validation\evidence\runs\LATEST") -ErrorAction SilentlyContinue | Select-Object -First 1)
  $package = "validation/packages/$runId"
  Invoke-Check "gxp: verify package (sha256 manifest)" $Path { pnpm gxp:verify $package }
  Invoke-Check "gxp: tampering is detected" $Path {
    $copy = Join-Path ([System.IO.Path]::GetTempPath()) "gxp-tamper-$runId"
    if (Test-Path $copy) { Remove-Item -LiteralPath $copy -Recurse -Force }
    Copy-Item -LiteralPath (Join-Path $Path $package) -Destination $copy -Recurse
    Add-Content -LiteralPath (Join-Path $copy "index.html") -Value "<!-- tampered -->"
    node scripts/gxp/verify-package.mjs $copy | Out-Null
    $detected = ($LASTEXITCODE -ne 0)
    Remove-Item -LiteralPath $copy -Recurse -Force
    if ($detected) { $global:LASTEXITCODE = 0 } else { $global:LASTEXITCODE = 1 }
  }
  Invoke-Check "gxp: a failed data check becomes one deviation per project" $Path {
    $scenarioFile = Join-Path $Path "validation\scenarios\TS-001-landing-page.yaml"
    $original = [System.IO.File]::ReadAllText($scenarioFile)
    [System.IO.File]::WriteAllText($scenarioFile, $original.Replace('equals: "{{system.name}}"', 'equals: "Deliberately wrong"'))
    try {
      Push-Location $web; pnpm e2e:gxp 2>&1 | Out-Null; Pop-Location
      pnpm gxp:package | Out-Null
      $latest = (Get-Content (Join-Path $Path "validation\evidence\runs\LATEST") | Select-Object -First 1)
      $csv = [System.IO.File]::ReadAllText((Join-Path $Path "validation\packages\$latest\deviations.csv"))
      $rows = @($csv.Trim() -split "`n" | Select-Object -Skip 1)
      $ansi = $csv.Contains([string][char]27)
      pnpm gxp:verify "validation/packages/$latest" | Out-Null
      $verified = ($LASTEXITCODE -eq 0)
      if ($rows.Count -eq 2 -and $rows[0] -match '"TS-001","desktop","D1"' -and -not $ansi -and $verified) { $global:LASTEXITCODE = 0 } else { Write-Host "    rows=$($rows.Count) ansi=$ansi verified=$verified"; $global:LASTEXITCODE = 1 }
    } finally {
      [System.IO.File]::WriteAllText($scenarioFile, $original)
    }
  }
}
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
