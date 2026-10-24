<#
.SYNOPSIS
  Installs gstack (garrytan/gstack, MIT) pinned to a reviewed commit, with telemetry, update checks,
  auto-upgrades and global hooks switched off.

.DESCRIPTION
  gstack installs globally into ~/.claude/skills/gstack. The kit uses only a selection of its skills
  (see the skill sdlc-flow, section "gstack"). This script:
    1. checks Git, Git Bash and Bun (>= 1.4.2, gstack's tested version);
    2. clones gstack and checks out the pinned commit (no floating branch);
    3. writes privacy and footprint settings BEFORE ./setup runs;
    4. runs ./setup without --team (no silent auto-update on session start);
    5. does NOT add gstack's "use /browse for all browsing" rule to any CLAUDE.md.
  Re-running with a newer -Commit is the only way to upgrade (review the diff first).

.EXAMPLE
  .\scripts\install-gstack.ps1
.EXAMPLE
  .\scripts\install-gstack.ps1 -Commit <sha> -Force
#>
[CmdletBinding()]
param(
  [string]$Commit = "00100f1598dcfc192f0f0f2d3345b6825737932a",  # gstack 1.91.186.0, reviewed 2026-10-24
  [string]$Target = (Join-Path $HOME ".claude\skills\gstack"),
  [switch]$Force
)

$ErrorActionPreference = "Stop"

function Invoke-Native([string]$File, [string[]]$Arguments, [string]$WorkDir) {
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

# Git Bash, not WSL: on Windows a bare `bash` may start WSL, where the tools are missing.
$gitBash = Join-Path $env:ProgramFiles "Git\bin\bash.exe"
if (-not (Test-Path $gitBash)) { throw "Git Bash not found at $gitBash. Install Git for Windows first." }
if (-not (Get-Command bun -ErrorAction SilentlyContinue)) {
  throw "Bun is required (>= 1.4.2). Install it with: winget install --id Oven-sh.Bun -e   (then open a new terminal)"
}
$bunVersion = (& bun --version).Trim()
if ([version]($bunVersion -replace "-.*$", "") -lt [version]"1.4.2") { throw "Bun $bunVersion is too old; gstack is tested with 1.4.2+." }

if (Test-Path $Target) {
  if (-not $Force) { throw "$Target already exists. Use -Force to re-pin it to commit $Commit." }
  Invoke-Native "git" @("fetch", "--quiet", "origin") $Target
} else {
  New-Item -ItemType Directory -Force -Path (Split-Path $Target) | Out-Null
  Invoke-Native "git" @("clone", "--quiet", "https://github.com/garrytan/gstack.git", $Target) (Split-Path $Target)
}
Invoke-Native "git" @("-c", "advice.detachedHead=false", "checkout", "--quiet", $Commit) $Target
$head = (& git -C $Target rev-parse HEAD).Trim()
if ($head -ne $Commit) { throw "Checked out $head instead of the pinned $Commit." }

Write-Host "==> Privacy and footprint settings (before setup)" -ForegroundColor Cyan
$settings = [ordered]@{
  telemetry          = "off"    # no usage telemetry
  update_check       = "false"  # no version check on every skill start
  auto_upgrade       = "false"  # never upgrade silently; re-run this script with a reviewed commit
  team_mode          = "false"  # no per-session auto-update
  timeline_stop_hook = "no"     # no global Stop hook (the kit has its own stop-check)
  plan_tune_hooks    = "no"     # no extra global hooks
  design_detector    = "off"    # no offer to install a third-party design engine
  founder_resources  = "false"  # no promotional resources in office-hours
}
foreach ($key in $settings.Keys) {
  Invoke-Native $gitBash @("-lc", "./bin/gstack-config set $key $($settings[$key])") $Target
}

Write-Host "==> gstack ./setup (pinned $($Commit.Substring(0, 12)), no --team)" -ForegroundColor Cyan
Invoke-Native $gitBash @("-lc", "./setup") $Target

Write-Host ""
Write-Host "gstack installed at $Target (commit $($Commit.Substring(0, 12)))." -ForegroundColor Green
Write-Host "The kit uses: /office-hours, /plan-ceo-review, /plan-design-review, /design-consultation, /design-shotgun, /design-review, /cso."
Write-Host "Do not add gstack's '/browse for all browsing' rule to CLAUDE.md; the kit uses the Playwright MCP and the Claude browser tools."
