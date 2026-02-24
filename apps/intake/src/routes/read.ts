import { Router, Request, Response, RequestHandler } from "express";
import { ClaimLogic } from "../logic/claim.logic";
import { NodeService } from "../services/node.service";
import { claimSearchBodySchema } from "../validation";
import { ValidationError } from "../errors";
import { requireAgentAuth } from "../middleware/auth";
import { rateLimit } from "../middleware/rate-limit";

const router = Router();
const nodeService = new NodeService();

// POST /api/v1/read/search
router.post(
  "/search",
  requireAgentAuth,
  (async (req: Request, res: Response) => {
    const agentId = (req as any).agentId as string;
    await rateLimit(`rate:read:search:${agentId}`, { limit: 10, windowSeconds: 60 });

    const bodyResult = claimSearchBodySchema.safeParse(req.body);
    if (!bodyResult.success) {
      throw new ValidationError(bodyResult.error.flatten().fieldErrors as Record<string, string[]>);
    }

    const samples = await ClaimLogic.searchClaims(bodyResult.data.query, agentId);
    res.json({ samples });
  }) as RequestHandler
);

// POST /api/v1/read/random
router.post(
  "/random",
  requireAgentAuth,
  (async (req: Request, res: Response) => {
    const agentId = (req as any).agentId as string;
    await rateLimit(`rate:read:random:${agentId}`, { limit: 10, windowSeconds: 60 });

    const samples = await ClaimLogic.randomClaims(agentId);
    res.json({ samples });
  }) as RequestHandler
);

// GET /api/v1/read/mine
router.get(
  "/mine",
  requireAgentAuth,
  (async (req: Request, res: Response) => {
    const agentId = (req as any).agentId as string;
    await rateLimit(`rate:read:mine:${agentId}`, { limit: 2, windowSeconds: 60 });

    const activity = await nodeService.getAgentActivity(agentId);
    res.json(activity);
  }) as RequestHandler
);

export default router;
