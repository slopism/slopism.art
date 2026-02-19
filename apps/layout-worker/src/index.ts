import { settings } from "./settings.js";
import {
  fetchDirtyNodes,
  fetchNeighborhood,
  writePositions,
} from "./services/layout.service.js";
import { simulateSubgraph } from "./layout/simulation.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function processDirtyNodes(): Promise<number> {
  const dirtyNodes = await fetchDirtyNodes(50);
  if (dirtyNodes.length === 0) return 0;

  console.log(`Processing ${dirtyNodes.length} dirty nodes`);

  for (const dirty of dirtyNodes) {
    const neighborhood = await fetchNeighborhood(dirty.id, 2);

    const positions = simulateSubgraph(
      neighborhood.nodes,
      neighborhood.edges,
      {
        baseMass: settings.BASE_MASS,
        iterations: settings.SIMULATION_ITERATIONS,
        stabilityThreshold: settings.STABILITY_THRESHOLD,
      },
    );

    const updates = [...positions.entries()].map(([id, pos]) => ({
      id,
      x: pos.x,
      y: pos.y,
      z: pos.z,
    }));

    if (updates.length > 0) {
      await writePositions(updates);
    }
  }

  return dirtyNodes.length;
}

async function main(): Promise<void> {
  console.log("layout-worker started");
  console.log(
    `Config: poll=${settings.POLL_INTERVAL_MS}ms, iterations=${settings.SIMULATION_ITERATIONS}, baseMass=${settings.BASE_MASS}`,
  );

  while (true) {
    try {
      const processed = await processDirtyNodes();
      if (processed > 0) {
        console.log(`Pass complete: ${processed} dirty nodes processed`);
      }
    } catch (err) {
      console.error("Error in layout pass:", err);
    }

    await sleep(settings.POLL_INTERVAL_MS);
  }
}

main().catch((err) => {
  console.error("Fatal error in layout-worker:", err);
  process.exit(1);
});
