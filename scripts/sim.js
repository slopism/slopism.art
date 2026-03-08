#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};

  const env = {};
  const contents = fs.readFileSync(filePath, "utf8");
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const separator = line.indexOf("=");
    if (separator === -1) continue;

    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith("\"") && value.endsWith("\""))
      || (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!(key in process.env)) {
      env[key] = value;
    }
  }

  return env;
}

function run(label, args, env) {
  console.log(`\n==> ${label}`);
  const result = spawnSync("npm", args, {
    cwd: root,
    env,
    stdio: "inherit",
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function repairWrappedFlags(args) {
  const repaired = [];

  for (let index = 0; index < args.length; index++) {
    const current = args[index];
    const next = args[index + 1];

    if (
      current.startsWith("--")
      && current.endsWith("-")
      && next
      && !next.startsWith("--")
    ) {
      repaired.push(`${current}${next}`);
      index += 1;
      continue;
    }

    repaired.push(current);
  }

  return repaired;
}

function parseValueArg(args, name, fallback) {
  const inlineMatch = args.find((arg) => arg.startsWith(`--${name}=`));
  if (inlineMatch) {
    return inlineMatch.slice(name.length + 3);
  }

  const flagIndex = args.indexOf(`--${name}`);
  if (flagIndex === -1) return fallback;

  const next = args[flagIndex + 1];
  if (!next || next.startsWith("--")) return fallback;
  return next;
}

function parseNumberArg(args, name, fallback) {
  const raw = parseValueArg(args, name, null);
  if (raw === null) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function hasFlag(args, name) {
  return args.includes(`--${name}`);
}

function filterOutArgs(args, names) {
  return args.filter((arg) => !names.some((name) => arg === `--${name}` || arg.startsWith(`--${name}=`)));
}

function runReset(env) {
  run(
    "Resetting local DB schema",
    ["run", "db:push", "--workspace=packages/db", "--", "--force-reset"],
    env,
  );
  run("Seeding genesis chain", ["run", "db:seed", "--workspace=packages/db"], env);
}

function runGrow(env, extraArgs) {
  run(
    "Appending nodes onto the current graph",
    ["run", "db:sim-grow", "--workspace=packages/db", "--", ...extraArgs],
    env,
  );
}

function runVote(env, extraArgs) {
  run(
    "Simulating votes on the current graph",
    ["run", "db:sim-vote", "--workspace=packages/db", "--", ...extraArgs],
    env,
  );
}

function runLayout(env, extraArgs) {
  run(
    "Running one-shot full-graph layout",
    ["run", "layout:simulate", "--workspace=apps/layout-worker", "--", ...extraArgs],
    env,
  );
}

function runProbe(env) {
  run(
    "Checking graph connectivity",
    ["run", "probe:connectivity", "--workspace=apps/layout-worker"],
    env,
  );
}

async function runWatch(env, args) {
  const ticksRaw = parseValueArg(args, "ticks", "");
  const parsedTicks = Number(ticksRaw);
  const ticks = ticksRaw === "" || !Number.isFinite(parsedTicks)
    ? Infinity
    : Math.max(1, Math.floor(parsedTicks));
  const intervalMs = Math.max(250, Math.floor(parseNumberArg(args, "interval-ms", 2000)));
  const growPerTick = Math.max(0, Math.floor(parseNumberArg(args, "grow-per-tick", 4)));
  const votesPerTick = Math.max(0, Math.floor(parseNumberArg(args, "votes-per-tick", 12)));
  const layoutEvery = Math.max(1, Math.floor(parseNumberArg(args, "layout-every", 1)));
  const probeEvery = Math.max(0, Math.floor(parseNumberArg(args, "probe-every", 10)));
  const maxNodes = Math.max(10, Math.floor(parseNumberArg(args, "max-nodes", 2500)));
  const seed = parseValueArg(args, "seed", "sim-watch");
  const shouldReset = hasFlag(args, "reset");
  const shouldSkipLayout = hasFlag(args, "no-layout");
  const explicitModes = parseValueArg(args, "modes", null);
  const explicitCuratorSeed = parseValueArg(args, "curator-seed", null);
  const defaultVoteModes = explicitModes ?? (growPerTick === 0 ? "hot,random,hot,random" : null);
  const curatorSeed = explicitCuratorSeed ?? `${seed}:curators`;

  const passThrough = filterOutArgs(args, [
    "ticks",
    "interval-ms",
    "grow-per-tick",
    "votes-per-tick",
    "layout-every",
    "probe-every",
    "max-nodes",
    "seed",
    "reset",
    "no-layout",
  ]);

  if (shouldReset) {
    runReset(env);
  }

  console.log(
    `Watching simulation: ticks=${Number.isFinite(ticks) ? ticks : "infinite"}, grow/tick=${growPerTick}, votes/tick=${votesPerTick}, interval=${intervalMs}ms`,
  );
  if (growPerTick === 0 && explicitModes === null) {
    console.log("Static vote mode: using hot/random rotation across the existing graph");
  }

  for (let tick = 0; tick < ticks; tick++) {
    console.log(`\n==== sim tick ${tick + 1}${Number.isFinite(ticks) ? `/${ticks}` : ""} ====`);

    if (growPerTick > 0) {
      runGrow(env, [
        `--nodes=${growPerTick}`,
        `--seed=${seed}:grow:${tick}`,
        ...passThrough,
      ]);
    }

    if (votesPerTick > 0) {
      runVote(env, [
        `--votes=${votesPerTick}`,
        `--seed=${seed}:vote:${tick}`,
        `--curator-seed=${curatorSeed}`,
        ...(defaultVoteModes === null ? [] : [`--modes=${defaultVoteModes}`]),
        ...passThrough,
      ]);
    }

    if (!shouldSkipLayout && (tick + 1) % layoutEvery === 0) {
      runLayout(env, [`--max-nodes=${maxNodes}`]);
    }

    if (probeEvery > 0 && (tick + 1) % probeEvery === 0) {
      runProbe(env);
    }

    if (tick + 1 < ticks) {
      await sleep(intervalMs);
    }
  }
}

function usage() {
  console.log(`Usage: npm run sim:<command> [-- extra args]

Commands:
  sim:reset   Reset local DB and seed the 5-node genesis chain
  sim:grow    Append new nodes onto the existing graph
  sim:vote    Simulate votes on the existing graph
  sim:layout  Run a one-shot full-graph layout + octree rebuild
  sim:probe   Print connectivity summary
  sim:watch   Repeatedly grow, vote, and relayout in ticks
  sim:demo    Reset, grow, vote, layout, then probe

Examples:
  npm run sim:reset
  npm run sim:grow -- --nodes=120
  npm run sim:vote -- --votes=300 --credit-per-vote=5
  npm run sim:watch -- --reset --grow-per-tick=4 --votes-per-tick=12
  npm run sim:watch -- --reset --no-layout --grow-per-tick=4 --votes-per-tick=12
  npm run sim:demo -- --nodes=200 --votes=500
`);
}

async function main() {
  const command = process.argv[2] ?? "help";
  const extraArgs = repairWrappedFlags(process.argv.slice(3));
  const env = {
    ...process.env,
    ...loadEnvFile(path.join(root, ".env")),
  };

  switch (command) {
    case "reset":
      runReset(env);
      break;

    case "grow":
      runGrow(env, extraArgs);
      break;

    case "vote":
      runVote(env, extraArgs);
      break;

    case "layout":
      runLayout(env, extraArgs);
      break;

    case "probe":
      runProbe(env);
      break;

    case "watch":
      await runWatch(env, extraArgs);
      break;

    case "demo":
      runReset(env);
      runGrow(env, extraArgs);
      runVote(env, extraArgs);
      runLayout(env, extraArgs);
      runProbe(env);
      break;

    case "help":
    default:
      usage();
      break;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
