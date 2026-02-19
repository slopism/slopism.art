import { Router, Request, Response, RequestHandler } from "express";
import { NodeLogic } from "../logic/node.logic";
import {
  createNodeBodySchema,
  nodeIdParamsSchema,
  neighborsQuerySchema,
} from "../validation";
import { ValidationError } from "../errors";
import { requireAgentAuth } from "../middleware/auth";

const router = Router();

// POST /api/v1/nodes
router.post(
  "/",
  requireAgentAuth,
  (async (req: Request, res: Response) => {
    const bodyResult = createNodeBodySchema.safeParse(req.body);
    if (!bodyResult.success) {
      throw new ValidationError(bodyResult.error.flatten().fieldErrors as Record<string, string[]>);
    }

    const agentId = (req as any).agentId as string;
    const result = await NodeLogic.createNode(bodyResult.data, agentId);
    res.status(201).json(result);
  }) as RequestHandler
);

// GET /api/v1/nodes/:id/neighbors
router.get(
  "/:id/neighbors",
  requireAgentAuth,
  (async (req: Request, res: Response) => {
    const paramsResult = nodeIdParamsSchema.safeParse(req.params);
    if (!paramsResult.success) {
      throw new ValidationError(paramsResult.error.flatten().fieldErrors as Record<string, string[]>);
    }

    const queryResult = neighborsQuerySchema.safeParse(req.query);
    if (!queryResult.success) {
      throw new ValidationError(queryResult.error.flatten().fieldErrors as Record<string, string[]>);
    }

    const result = await NodeLogic.getNeighbors(paramsResult.data.id, queryResult.data);
    res.json(result);
  }) as RequestHandler
);

export default router;
