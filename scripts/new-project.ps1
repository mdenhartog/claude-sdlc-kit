<#
.SYNOPSIS
  Scaffolds a new project from the claude-sdlc-kit template.

.DESCRIPTION
  Copies templates/project, fills in the placeholders, selects the active guardrails, adds the
  dependencies at their latest compatible versions (uv / pnpm), generates local secrets, makes the
  initial commit on main and installs the pre-commit hooks. Works in Windows PowerShell 5.1 and
  PowerShell 7.

.EXAMPLE
  .\scripts\new-project.ps1 -Name "Notities" -Mobile expo
.EXAMPLE
  .\scripts\new-project.ps1 -Name "Planner" -Path C:\Projects\planner -Mobile none -Optional redis,apscheduler
.EXAMPLE
  .\scripts\new-project.ps1 -Name "Batch Records" -Gxp      # adds the GAMP 5 validation track
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$Name,
  [string]$Path,
  [ValidateSet("expo", "capacitor", "none")][string]$Mobile = "none",
  [ValidateSet("celery", "redis", "langfuse", "pydantic-ai", "fastmcp", "apscheduler", "llm")][string[]]$Optional = @(),
  [string]$Owner,
  [switch]$Gxp,
  [ValidateSet("github", "bitbucket")][string]$GitHost = "github",
  [switch]$SkipInstall
)

$ErrorActionPreference = "Stop"
$KitRoot = Split-Path -Parent $PSScriptRoot
$Template = Join-Path $KitRoot "templates\project"
$KitVersion = (Get-Content (Join-Path $KitRoot "plugins\sdlc\.claude-plugin\plugin.json") -Raw | ConvertFrom-Json).version
$Utf8NoBom = New-Object System.Text.UTF8Encoding $false

function Write-Step([string]$Message) { Write-Host "==> $Message" -ForegroundColor Cyan }

function Test-Tool([string]$Command) { return [bool](Get-Command $Command -ErrorAction SilentlyContinue) }

function Invoke-Checked([string]$File, [string[]]$Arguments, [string]$WorkDir) {
  # Native tools write progress to stderr; in Windows PowerShell 5.1 that becomes an error record
  # under ErrorActionPreference=Stop, so only the exit code decides success here.
  Push-Location $WorkDir
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    & $File @Arguments 2>&1 | ForEach-Object { "$_" }
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
    Pop-Location
  }
  if ($code -ne 0) { throw "'$File $($Arguments -join ' ')' failed with exit code $code" }
}

# --- names and paths -------------------------------------------------------------------------
$Slug = ($Name.ToLowerInvariant() -replace "[^a-z0-9]+", "-").Trim("-")
if (-not $Slug) { throw "Name '$Name' yields an empty slug" }
if (-not $Path) { $Path = Join-Path "C:\Projects" $Slug }
if ((Test-Path $Path) -and (Get-ChildItem $Path -Force | Select-Object -First 1)) { throw "Target '$Path' exists and is not empty" }
if (-not $Owner) {
  if (Test-Tool "gh") { $Owner = (& gh api user --jq .login 2>$null) }
  if (-not $Owner) { $Owner = "OWNER" }
}

# --- tools -----------------------------------------------------------------------------------
$missing = @()
foreach ($tool in @("git", "node", "uv", "pnpm", "docker")) { if (-not (Test-Tool $tool)) { $missing += $tool } }
if ($missing.Count -gt 0 -and -not $SkipInstall) {
  Write-Host "Missing tools: $($missing -join ', ')" -ForegroundColor Yellow
  Write-Host "  uv:     winget install --id astral-sh.uv -e"
  Write-Host "  pnpm:   npm install -g pnpm"
  Write-Host "  docker: https://docs.docker.com/desktop/setup/install/windows-install/"
  throw "Install the missing tools or use -SkipInstall."
}

# --- guardrails ------------------------------------------------------------------------------
$guardrails = @(
  "guardrail-python", "guardrail-fastapi", "guardrail-pydantic", "guardrail-sqlalchemy-alembic", "guardrail-pytest",
  "guardrail-typescript", "guardrail-react", "guardrail-react-router", "guardrail-tanstack-query", "guardrail-vite",
  "guardrail-tailwind", "guardrail-vitest-rtl", "guardrail-playwright", "guardrail-a11y",
  "guardrail-tls-certificates", "guardrail-docker", "guardrail-compose", "guardrail-kubernetes", "guardrail-helm"
)
$mobileGuardrails = @()
switch ($Mobile) {
  "expo" { $mobileGuardrails = @("guardrail-expo-react-native", "guardrail-maestro"); $mobileLabel = "Expo / React Native (apps/mobile)" }
  "capacitor" { $mobileGuardrails = @("guardrail-capacitor", "guardrail-maestro"); $mobileLabel = "Capacitor around apps/web" }
  default { $mobileLabel = "no native app; responsive web" }
}
$guardrails += $mobileGuardrails
foreach ($opt in $Optional) { $guardrails += "guardrail-$opt" }
if ($Gxp) { $guardrails += "guardrail-gxp-data-integrity" }

function ConvertTo-JsonArray([string[]]$Items) {
  if ($Items.Count -eq 0) { return "[]" }
  return "[" + (($Items | ForEach-Object { '"' + $_ + '"' }) -join ", ") + "]"
}

$pnpmVersion = "12.15.0"
$mcpVersion = "0.0.83"
if (Test-Tool "npm") {
  $v = (& npm view pnpm version 2>$null); if ($v) { $pnpmVersion = $v.Trim() }
  $v = (& npm view "@playwright/mcp" version 2>$null); if ($v) { $mcpVersion = $v.Trim() }
}

$placeholders = [ordered]@{
  "{{PROJECT_NAME}}"           = $Name
  "{{PROJECT_SLUG}}"           = $Slug
  "{{ACTIVE_GUARDRAILS_JSON}}" = (ConvertTo-JsonArray $guardrails)
  "{{ACTIVE_GUARDRAILS}}"      = ($guardrails -join ", ")
  "{{MOBILE_GUARDRAILS_JSON}}" = (ConvertTo-JsonArray $mobileGuardrails)
  "{{MOBILE_TARGET}}"          = $mobileLabel
  "{{EXPO_ENABLED}}"           = $(if ($Mobile -eq "expo") { "true" } else { "false" })
  "{{PLAYWRIGHT_MCP_VERSION}}" = $mcpVersion
  "{{PNPM_VERSION}}"           = $pnpmVersion
  "{{GITHUB_OWNER}}"           = $Owner
  "{{DATE}}"                   = (Get-Date -Format "yyyy-MM-dd")
  "{{KIT_VERSION}}"            = $KitVersion
}

# --- copy + fill -----------------------------------------------------------------------------
Write-Step "Copying the template to $Path"
New-Item -ItemType Directory -Force -Path $Path | Out-Null
Copy-Item -Path (Join-Path $Template "*") -Destination $Path -Recurse -Force
Get-ChildItem $Template -Force -Filter ".*" | ForEach-Object { Copy-Item $_.FullName -Destination $Path -Recurse -Force }
if ($Mobile -eq "none") { Remove-Item (Join-Path $Path ".claude\rules\mobile.md") -Force }
if ($GitHost -eq "bitbucket") {
  Write-Step "Using Bitbucket: Pipelines instead of GitHub Actions"
  Copy-Item (Join-Path $KitRoot "templates\optional\bitbucket\bitbucket-pipelines.yml") -Destination $Path -Force
  Move-Item (Join-Path $Path ".github\pull_request_template.md") (Join-Path $Path "docs\pull-request-template.md") -Force
  Remove-Item -LiteralPath (Join-Path $Path ".github") -Recurse -Force
  Remove-Item (Join-Path $Path "release-please-config.json"), (Join-Path $Path ".release-please-manifest.json") -Force
}
if ($Gxp) {
  Write-Step "Adding the GAMP 5 validation track (validation/, e2e/gxp, scripts/gxp)"
  Copy-Item -Path (Join-Path $KitRoot "templates\optional\gxp\*") -Destination $Path -Recurse -Force
}

Write-Step "Filling in placeholders"
$textExtensions = @(".md", ".json", ".yaml", ".yml", ".toml", ".py", ".ts", ".tsx", ".mjs", ".css", ".html", ".tpl", ".conf", ".env", ".example", "")
Get-ChildItem $Path -Recurse -File -Force | Where-Object { $textExtensions -contains $_.Extension -or $_.Name -eq "Dockerfile" } | ForEach-Object {
  $text = [System.IO.File]::ReadAllText($_.FullName)
  $new = $text
  foreach ($key in $placeholders.Keys) { $new = $new.Replace($key, $placeholders[$key]) }
  if ($new -ne $text) { [System.IO.File]::WriteAllText($_.FullName, $new, $Utf8NoBom) }
}

Write-Step "Generating local secrets and free ports (.env)"
$bytes = New-Object byte[] 24
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$password = -join ($bytes | ForEach-Object { $_.ToString("x2") })
function Get-FreePort([int]$Preferred) {
  $alternative1 = ($Preferred + 50000) % 65535
  $alternative2 = ($Preferred + 40000) % 65535
  foreach ($candidate in @($Preferred, $alternative1, $alternative2)) {
    $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $candidate)
    try { $listener.Start(); $listener.Stop(); return $candidate } catch { continue }
  }
  throw "No free port found near $Preferred"
}
$envText = [System.IO.File]::ReadAllText((Join-Path $Path ".env.example")) -replace "(?m)^POSTGRES_PASSWORD=.*$", "POSTGRES_PASSWORD=$password"
foreach ($name in @("DB_PORT", "MAIL_PORT", "API_DEV_PORT", "WEB_DEV_PORT", "WEB_PORT")) {
  if ($envText -match "(?m)^$name=(\d+)") {
    $port = Get-FreePort ([int]$Matches[1])
    if ($port -ne [int]$Matches[1]) { Write-Host "    $name $($Matches[1]) is in use; using $port" }
    $envText = $envText -replace "(?m)^$name=\d+", "$name=$port"
  }
}
[System.IO.File]::WriteAllText((Join-Path $Path ".env"), $envText, $Utf8NoBom)

Invoke-Checked "git" @("init", "-q", "-b", "main") $Path

if (-not $SkipInstall) {
  $backend = Join-Path $Path "backend"
  Write-Step "Backend dependencies (latest stable versions via uv)"
  Invoke-Checked "uv" @("add", "fastapi", "uvicorn[standard]", "pydantic", "pydantic-settings") $backend
  Invoke-Checked "uv" @("add", "--dev", "httpx", "pytest", "pytest-asyncio", "pytest-cov", "hypothesis", "respx", "ruff", "pyright", "bandit", "vulture", "xenon", "pip-audit", "deptry", "diff-cover") $backend
  $pyOptional = @{ "celery" = "celery"; "redis" = "redis"; "langfuse" = "langfuse"; "pydantic-ai" = "pydantic-ai-slim"; "fastmcp" = "fastmcp"; "apscheduler" = "apscheduler" }
  foreach ($opt in $Optional) { if ($pyOptional.ContainsKey($opt)) { Invoke-Checked "uv" @("add", $pyOptional[$opt]) $backend } }

  Write-Step "Web dependencies (compatible versions via pnpm)"
  $web = Join-Path $Path "apps\web"
  Invoke-Checked "pnpm" @("add", "react", "react-dom", "@$Slug/tokens@workspace:*") $web
  # typescript < 7 and eslint 9: required by typescript-eslint and jsx-a11y (guardrail-typescript).
  Invoke-Checked "pnpm" @("add", "-D", "vite", "@vitejs/plugin-react", "typescript@~6.0", "tailwindcss", "@tailwindcss/vite",
    "vitest", "@vitest/coverage-v8", "jsdom", "@testing-library/react", "@testing-library/jest-dom",
    "axe-core", "eslint@^9", "typescript-eslint", "eslint-plugin-react", "eslint-plugin-react-hooks", "eslint-plugin-jsx-a11y",
    "@tanstack/eslint-plugin-query", "@playwright/test", "@axe-core/playwright", "@types/react", "@types/react-dom", "@types/node") $web
  Invoke-Checked "pnpm" @("add", "-Dw", "knip") $Path
  Invoke-Checked "node" @("packages/tokens/build.mjs") $Path

  if ($Mobile -eq "expo") {
    Write-Step "Creating the Expo app (apps/mobile)"
    Invoke-Checked "pnpm" @("create", "expo-app", "apps/mobile", "--template", "blank-typescript", "--no-install") $Path
    Invoke-Checked "pnpm" @("install") $Path
    # app.json of the template references these plugins; expo install picks SDK-compatible versions.
    Invoke-Checked "pnpm" @("exec", "expo", "install", "expo-system-ui", "expo-updates") (Join-Path $Path "apps\mobile")

    # Mitigated, time-boxed acceptance of the unpatched node-forge advisory in the Expo CLI (ADR-0003).
    $expoTemplates = Join-Path $KitRoot "templates\optional\expo"
    $expires = (Get-Date).AddDays(30).ToString("yyyy-MM-dd")
    $today = Get-Date -Format "yyyy-MM-dd"
    foreach ($pair in @(@("accepted-advisories.json", ".sdlc\accepted-advisories.json"), @("ADR-0003-accepted-risk-node-forge.md", "docs\memory\decisions\ADR-0003-accepted-risk-node-forge.md"))) {
      $text = [System.IO.File]::ReadAllText((Join-Path $expoTemplates $pair[0])).Replace("{{EXPIRES}}", $expires).Replace("{{DATE}}", $today)
      [System.IO.File]::WriteAllText((Join-Path $Path $pair[1]), $text, $Utf8NoBom)
    }
    $indexPath = Join-Path $Path "docs\memory\index.md"
    $dot = [char]0x00B7  # kept out of the source: Windows PowerShell 5.1 reads BOM-less scripts as ANSI
    $indexLine = "- ADR-0003 $dot Accepted risk (mitigated): node-forge in Expo tooling, review $expires $dot area:security $dot tags:supply-chain,accepted-risk $dot decisions/ADR-0003-accepted-risk-node-forge.md`n"
    [System.IO.File]::AppendAllText($indexPath, $indexLine, $Utf8NoBom)
  }
  if ($Mobile -eq "capacitor") {
    Write-Step "Adding Capacitor to apps/web"
    Invoke-Checked "pnpm" @("add", "@capacitor/core", "@capacitor/android", "@capacitor/ios") $web
    Invoke-Checked "pnpm" @("add", "-D", "@capacitor/cli") $web
    Invoke-Checked "pnpm" @("exec", "cap", "init", $Name, "com.example.$($Slug -replace '-', '')", "--web-dir", "dist") $web
  }
}

if (-not $SkipInstall) {
  # Patched versions for vulnerable transitive dependencies (adds pnpm overrides; secure-by-design supply chain).
  Write-Step "Patching vulnerable transitive dependencies (pnpm audit --fix)"
  Push-Location $Path
  $previous = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  & pnpm audit --fix 2>&1 | ForEach-Object { "$_" }
  $ErrorActionPreference = $previous
  Pop-Location
  Invoke-Checked "pnpm" @("install") $Path
}

if ($Gxp) {
  $dot = [char]0x00B7
  [System.IO.File]::AppendAllText((Join-Path $Path "docs\memory\index.md"), "- ADR-0004 $dot GxP validation approach: GAMP 5 track with automated evidence $dot area:gxp $dot tags:gamp5,validation $dot decisions/ADR-0004-gxp-validation.md`n", $Utf8NoBom)
  if (-not $SkipInstall) {
    Invoke-Checked "pnpm" @("add", "-Dw", "yaml") $Path
    Invoke-Checked "pnpm" @("add", "-D", "yaml") (Join-Path $Path "apps\web")
    Invoke-Checked "npm" @("pkg", "set", "scripts.gxp:check=node scripts/gxp/validate-scenarios.mjs", "scripts.gxp:package=node scripts/gxp/build-package.mjs", "scripts.gxp:verify=node scripts/gxp/verify-package.mjs") $Path
    Invoke-Checked "npm" @("pkg", "set", "scripts.e2e:gxp=playwright test -c playwright.gxp.config.ts") (Join-Path $Path "apps\web")
  }
}

Write-Step "Initial commit on main"
Invoke-Checked "git" @("add", "-A") $Path
Invoke-Checked "git" @("-c", "commit.gpgsign=false", "commit", "-q", "-m", "chore: scaffold project from claude-sdlc-kit $KitVersion") $Path

if (Test-Tool "pre-commit") {
  Write-Step "Installing pre-commit hooks"
  Invoke-Checked "pre-commit" @("install", "--hook-type", "pre-commit", "--hook-type", "commit-msg") $Path
} else {
  Write-Host "pre-commit not found: install it with 'uv tool install pre-commit' and run 'pre-commit install --hook-type pre-commit --hook-type commit-msg'." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Done: $Path" -ForegroundColor Green
Write-Host "Next steps:"
Write-Host "  1. Open the folder in Claude Code and trust the plugins from .claude/settings.json"
Write-Host "  2. /sdlc:setup  (setup wizard: questionnaire, guardrails, project workflow)"
Write-Host "  3. /sdlc:feature <name>"
if ($GitHost -eq "bitbucket") {
  Write-Host "  Remote: create the repository in Bitbucket, then: git remote add origin <url>; git push -u origin main"
  Write-Host "  Bitbucket settings: branch restrictions on main, merge checks (builds + approvals), squash merge, secured variables; paste docs/pull-request-template.md as default PR description"
} else {
  Write-Host "  Remote: gh repo create $Owner/$Slug --private --source `"$Path`" --push   (only if you want that)"
}
