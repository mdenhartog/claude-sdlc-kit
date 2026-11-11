# Linux test bench for the kit (scripts/linux-smoketest.mjs): Debian with the tools a developer
# installs once (Git, Node 24, uv, pnpm, pre-commit, Docker CLI + Compose + Buildx, Claude Code CLI,
# Playwright's system libraries). Docker itself is the host's engine through the mounted socket.
FROM docker:29-cli AS docker-cli
FROM ghcr.io/astral-sh/uv:0.13 AS uv

FROM node:24-bookworm
ENV DEBIAN_FRONTEND=noninteractive \
    PATH=/root/.local/bin:$PATH \
    UV_LINK_MODE=copy
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates curl python3 \
 && rm -rf /var/lib/apt/lists/*
COPY --from=docker-cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker-cli /usr/local/libexec/docker/cli-plugins /usr/local/libexec/docker/cli-plugins
COPY --from=uv /uv /uvx /usr/local/bin/
RUN npm install -g pnpm@12 @anthropic-ai/claude-code \
 && uv tool install --python 3.13 pre-commit \
 && npx -y playwright@latest install-deps chromium \
 && git config --global user.name "Linux smoketest" \
 && git config --global user.email "smoketest@example.invalid" \
 && git config --global init.defaultBranch main
WORKDIR /kit
