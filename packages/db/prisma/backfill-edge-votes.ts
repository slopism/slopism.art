import { prisma } from "../src/index";

type EdgeStats = {
  voteCount: number;
  netScore: number;
};

async function main() {
  console.log("Resetting edge vote counters...");
  await prisma.edge.updateMany({
    data: {
      voteCount: 0,
      netScore: 0,
    },
  });

  console.log("Loading votes and chain paths...");
  const votes = await prisma.vote.findMany({
    include: {
      chain: {
        include: {
          chainNodes: {
            orderBy: { position: "asc" },
          },
        },
      },
    },
  });

  const edgeStats = new Map<string, EdgeStats>();

  for (const vote of votes) {
    const nodeIds = vote.chain.chainNodes.map((chainNode) => chainNode.nodeId);

    for (let i = 0; i < nodeIds.length - 1; i++) {
      const key = `${nodeIds[i]}:${nodeIds[i + 1]}`;
      const current = edgeStats.get(key) ?? { voteCount: 0, netScore: 0 };

      edgeStats.set(key, {
        voteCount: current.voteCount + 1,
        netScore: current.netScore + vote.value,
      });
    }
  }

  console.log(`Replaying stats onto ${edgeStats.size} edges...`);
  const entries = [...edgeStats.entries()];
  for (let i = 0; i < entries.length; i += 100) {
    const chunk = entries.slice(i, i + 100);

    await prisma.$transaction(
      chunk.map(([key, stats]) => {
        const [parentId, childId] = key.split(":");

        return prisma.edge.updateMany({
          where: { parentId, childId },
          data: {
            voteCount: stats.voteCount,
            netScore: stats.netScore,
          },
        });
      }),
    );
  }

  console.log("Edge vote backfill complete.", {
    votes: votes.length,
    updatedEdges: edgeStats.size,
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
