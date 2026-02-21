import { defineConfig } from "playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const keepDebugArtifacts = process.env.PLAYWRIGHT_DEBUG_ARTIFACTS === "1";
const reporter = keepDebugArtifacts
  ? [
      ["list"],
      [
        "html",
        {
          open: "never",
          outputFolder: "context/codex-graph-iteration/playwright-report",
        },
      ],
    ]
  : [["list"]];

export default defineConfig({
  testDir: "./apps/site/e2e",
  testMatch: ["**/*.e2e.ts"],
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter,
  outputDir: "context/codex-graph-iteration/test-results",
  use: {
    baseURL,
    viewport: { width: 1600, height: 900 },
    trace: keepDebugArtifacts ? "retain-on-failure" : "off",
    screenshot: "only-on-failure",
    video: keepDebugArtifacts ? "retain-on-failure" : "off",
  },
  webServer: {
    command: "npm run dev --workspace=@slopism/site",
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
