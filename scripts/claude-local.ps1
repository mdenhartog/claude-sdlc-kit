<#
.SYNOPSIS
  Starts Claude Code against a local Ollama model for light tasks (skill model-routing).

.DESCRIPTION
  Uses Ollama's Anthropic-compatible API (Ollama >= 0.14). The environment variables are set only
  for this process, so other Claude Code sessions keep using Anthropic. All model tiers (haiku,
  sonnet, opus) map to the local model inside this session. Hooks and guardrails still apply; work
  done here still passes the normal gates before merge.

.EXAMPLE
  .\scripts\claude-local.ps1                         # interactive session with qwen3:8b
.EXAMPLE
  .\scripts\claude-local.ps1 -Model qwen3-coder -- -p "Summarise the last 10 commits"
#>
[CmdletBinding(PositionalBinding = $false)]
param(
  [string]$Model = "qwen3:8b",
  [string]$Endpoint = "http://localhost:11434",
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$ClaudeArgs = @()
)

$ErrorActionPreference = "Stop"

try {
  $version = (Invoke-RestMethod -Uri "$Endpoint/api/version" -TimeoutSec 5).version
} catch {
  throw "Ollama is not reachable at $Endpoint. Start it (ollama serve) with OLLAMA_CONTEXT_LENGTH=32768."
}
if ([version]($version -replace "-.*$", "") -lt [version]"0.14.0") { throw "Ollama $version is too old; the Anthropic-compatible API needs 0.14+." }

$models = (Invoke-RestMethod -Uri "$Endpoint/api/tags" -TimeoutSec 10).models | ForEach-Object { $_.name }
if ($models -notcontains $Model -and $models -notcontains "$Model`:latest") {
  throw "Model '$Model' is not pulled. Run: ollama pull $Model   (available: $($models -join ', '))"
}
if (-not $env:OLLAMA_CONTEXT_LENGTH -or [int]$env:OLLAMA_CONTEXT_LENGTH -lt 32768) {
  Write-Host "Note: Claude Code needs a context window of at least 32K tokens; start Ollama with OLLAMA_CONTEXT_LENGTH=32768 if answers look truncated." -ForegroundColor Yellow
}

$env:ANTHROPIC_BASE_URL = $Endpoint
$env:ANTHROPIC_AUTH_TOKEN = "ollama"   # placeholder; Ollama ignores it
$env:ANTHROPIC_API_KEY = ""
$env:ANTHROPIC_DEFAULT_HAIKU_MODEL = $Model
$env:ANTHROPIC_DEFAULT_SONNET_MODEL = $Model
$env:ANTHROPIC_DEFAULT_OPUS_MODEL = $Model
$env:CLAUDE_CODE_SUBAGENT_MODEL = $Model

Write-Host "Claude Code on local model $Model (Ollama $version) - light tasks only; gates still run on the normal tiers." -ForegroundColor Cyan
& claude --model $Model @ClaudeArgs
exit $LASTEXITCODE
