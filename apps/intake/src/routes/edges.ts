import { Router, Request, Response, RequestHandler } from "express";
import { EdgeLogic } from "../logic/edge.logic";
import { createEdgeBodySchema } from "../validation";
import { ValidationError } from "../errors";
import { requireAgentAuth } from "../middleware/auth";

const router = Router();

// POST /api/v1/edges
router.post(
  "/",
  requireAgentAuth,
  (async (req: Request, res: Response) => {
    const bodyResult = createEdgeBodySchema.safeParse(req.body);
    if (!bodyResult.success) {
      throw new ValidationError(bodyResult.error.flatten().fieldErrors as Record<string, string[]>);
    }

    const agentId = (req as any).agentId as string;
    const result = await EdgeLogic.createEdge(bodyResult.data, agentId);
    res.status(201).json(result);
  }) as RequestHandler
);

export default router;
