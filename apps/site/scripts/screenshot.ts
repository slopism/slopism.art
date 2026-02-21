import { chromium } from "playwright";

const url = process.argv[2] || "http://localhost:3000/le-vin-nouveau";
const output = process.argv[3] || "/tmp/graph.png";
const waitMs = parseInt(process.argv[4] || "4000", 10);

async function main() {
  const browser = await chromium.launch({
    args: [
      "--use-gl=angle",
      // "--use-angle=swiftshader",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
    ],
  });

  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  // Collect console messages
  const errors: string[] = [];
  const logs: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
    else logs.push(`[${msg.type()}] ${msg.text()}`);
  });

  // Track network requests
  const apiCalls: string[] = [];
  page.on("request", (req) => {
    const url = req.url();
    if (url.includes("/api/")) {
      apiCalls.push(`${req.method()} ${url}`);
    }
  });

  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(waitMs);

  // Try screenshot with a generous timeout
  try {
    await page.screenshot({ path: output, fullPage: false, timeout: 60_000 });
    console.log(`Screenshot saved to ${output}`);
  } catch (e) {
    console.log(`Screenshot failed: ${(e as Error).message}`);
    // Try viewport-only screenshot as fallback
    try {
      await page.screenshot({ path: output, clip: { x: 0, y: 0, width: 1280, height: 800 }, timeout: 30_000 });
      console.log(`Fallback screenshot saved to ${output}`);
    } catch {
      console.log("Both screenshot methods failed");
    }
  }

  if (errors.length > 0) {
    console.log(`\nConsole errors (${errors.length}):`);
    for (const e of errors) console.log(`  - ${e.slice(0, 200)}`);
  }

  if (logs.length > 0) {
    console.log(`\nConsole logs (${Math.min(logs.length, 20)}):`);
    for (const l of logs.slice(0, 20)) console.log(`  ${l.slice(0, 200)}`);
  }

  if (apiCalls.length > 0) {
    console.log(`\nAPI calls (${apiCalls.length}):`);
    for (const c of apiCalls.slice(0, 30)) console.log(`  ${c.slice(0, 200)}`);
  }

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
