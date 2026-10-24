#!/usr/bin/env node
// Runs the full smoketest on Linux, from any machine with Docker (Windows, macOS or Linux).
//
// Builds a Debian test bench (scripts/linux/Dockerfile), copies the kit's working tree into it and
// runs `node scripts/smoketest.mjs` there. The bench uses the host's Docker engine through the
// socket, with host networking. Its work folder is a Docker volume mounted at the volume's own path
// on the Docker host, so containers started from inside the bench (compose, hadolint, helm, the
// Docker-based pre-commit hooks) see the same files at the same path - as on a Linux workstation.
// (A bind mount of the Docker host's /tmp is not used: it is often mounted noexec.)
//
//   node scripts/linux-smoketest.mjs                    # same defaults as smoketest.mjs
//   node scripts/linux-smoketest.mjs -- --mobile none   # options after -- go to smoketest.mjs
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { hasTool, run, step } from "./lib/kit.mjs";

const { values: opts, positionals: smokeArgs } = parseArgs({
  allowPositionals: true,
  options: {
    image: { type: "string", default: "claude-sdlc-kit/linux-bench:local" },
    volume: { type: "string", default: "sdlc-kit-linux" },
  },
});
if (!hasTool("docker")) throw new Error("Docker is required.");
const kitRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
run("docker", ["volume", "create", opts.volume], { capture: true });
const work = run("docker", ["volume", "inspect", "-f", "{{.Mountpoint}}", opts.volume], { capture: true }).stdout.trim();

step("Building the Linux test bench");
run("docker", ["build", "-t", opts.image, join(kitRoot, "scripts", "linux")]);

step(`Running the smoketest on Linux (work folder ${work} on the Docker host)`);
const inside = [
  "set -eu",
  'git config --global --add safe.directory "*"',
  `rm -rf "${work}/kit" && mkdir -p "${work}/kit"`,
  // Working tree as the developer sees it: tracked + untracked files, without ignored ones.
  `cd /kit-src && git ls-files -z --cached --others --exclude-standard | tar --null -T - -cf - | tar -xf - -C "${work}/kit"`,
  `cd "${work}/kit" && git init -q && git -c core.safecrlf=false add -A && git -c commit.gpgsign=false commit -qm "linux bench snapshot"`,
  // Re-check out from the index so line endings are what a Linux clone gets (eol=lf), not the host checkout.
  "git checkout-index --force --all",
  `node scripts/smoketest.mjs --path "${work}/sdlc-smoketest" "$@"`,
].join("\n");
const { status } = run("docker", [
  "run", "--rm", "--network", "host",
  "-v", "/var/run/docker.sock:/var/run/docker.sock",
  "-v", `${opts.volume}:${work}`,
  "-v", `${kitRoot}:/kit-src:ro`,
  "-e", "CI=1",
  opts.image, "bash", "-c", inside, "linux-smoketest", ...smokeArgs,
], { allowFail: true });
process.exit(status);
