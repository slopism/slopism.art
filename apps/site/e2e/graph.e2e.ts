import fs from "node:fs";
import path from "node:path";
import { expect, test } from "playwright/test";

const GRAPH_PATH = "/le-vin-nouveau";
const SHOT_DIR = path.resolve(process.cwd(), "context/codex-graph-iteration");

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

test.describe("Le Vin Nouveau Graph", () => {
  async function waitForGraphLoad(page: Parameters<typeof test>[0]["page"]) {
    const sampleResponse = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/graph/sample") && res.status() === 200,
      { timeout: 60_000 },
    );

    const chainOverlayResponse = page.waitForResponse(
      (res) =>
        res.url().includes("/api/v1/graph/chain-overlay") &&
        res.status() === 200,
      { timeout: 60_000 },
    );

    await page.goto(GRAPH_PATH, { waitUntil: "domcontentloaded" });
    await Promise.all([sampleResponse, chainOverlayResponse]);

    await expect(page.getByText(/loading chain/i)).toBeHidden({
      timeout: 60_000,
    });
  }

  test("loads graph data and captures a screenshot", async ({ page }) => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    await waitForGraphLoad(page);

    // Give the renderer a short settling window before capture.
    await page.waitForTimeout(3_000);

    const filePath = path.join(SHOT_DIR, `graph-${timestamp()}.png`);
    await page.screenshot({ path: filePath, fullPage: true });

    expect(fs.existsSync(filePath)).toBeTruthy();
    test.info().annotations.push({
      type: "graph-shot",
      description: filePath,
    });
    console.log(`Graph screenshot saved: ${filePath}`);
  });

  test("zooms in and captures close-up screenshot", async ({ page }) => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    await waitForGraphLoad(page);
    await page.waitForTimeout(3_000);

    for (let i = 0; i < 10; i++) {
      await page.mouse.wheel(0, -1_100);
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(1_200);

    const filePath = path.join(SHOT_DIR, `graph-${timestamp()}-zoom-in.png`);
    await page.screenshot({ path: filePath, fullPage: true });

    expect(fs.existsSync(filePath)).toBeTruthy();
    test.info().annotations.push({
      type: "graph-zoom-shot",
      description: filePath,
    });
    console.log(`Graph zoom screenshot saved: ${filePath}`);
  });
});
