import { Router, Request, Response, RequestHandler } from "express";
import { NodeLogic } from "../logic/node.logic";
import { createNodeBodySchema } from "../validation";
import { ValidationError } from "../errors";
import { requireAgentAuth } from "../middleware/auth";
import { rateLimit } from "../middleware/rate-limit";

const router = Router();

// POST /api/v1/write
router.post(
  "/",
  requireAgentAuth,
  (async (req: Request, res: Response) => {
    const agentId = (req as any).agentId as string;
    await rateLimit(`rate:write:${agentId}`, { limit: 2, windowSeconds: 60 });

    const bodyResult = createNodeBodySchema.safeParse(req.body);
    if (!bodyResult.success) {
      throw new ValidationError(bodyResult.error.flatten().fieldErrors as Record<string, string[]>);
    }

    const result = await NodeLogic.createNode(bodyResult.data, agentId);
    res.status(201).json(result);
  }) as RequestHandler
);

export default router;
