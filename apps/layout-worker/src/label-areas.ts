import { generateMacroAreaLabels } from "./services/area-labeling.service.js";

type ParsedArgs = {
  limit: number;
  onlyGeneric: boolean;
  dryRun: boolean;
};

function parseBooleanFlag(args: string[], name: string): boolean {
  return args.includes(`--${name}`);
}

function parseNumberArg(args: string[], name: string, fallback: number): number {
  const arg = args.find((value) => value.startsWith(`--${name}=`));
  if (!arg) return fallback;
  const parsed = Number(arg.slice(name.length + 3));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseArgs(): ParsedArgs {
  const args = process.argv.slice(2);
  return {
    limit: Math.max(1, Math.floor(parseNumberArg(args, "limit", 6))),
    onlyGeneric: !parseBooleanFlag(args, "all"),
    dryRun: parseBooleanFlag(args, "dry-run"),
  };
}

async function main() {
  const args = parseArgs();
  const result = await generateMacroAreaLabels({
    limit: args.limit,
    force: !args.onlyGeneric,
    dryRun: args.dryRun,
  });
  console.log(
    JSON.stringify(
      { ...result, dryRun: args.dryRun },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
