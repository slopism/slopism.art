import { Router, Request, Response, RequestHandler } from "express";
import { AuthLogic } from "../logic/auth.logic";
import {
  registerAgentBodySchema,
  issueTokenBodySchema,
  refreshTokenBodySchema,
} from "../validation";
import { ValidationError } from "../errors";
import { rateLimit, reserveRateLimit } from "../middleware/rate-limit";

const router = Router();

// POST /api/v1/auth/register
router.post(
  "/register",
  (async (req: Request, res: Response) => {
    const ip = req.ip ?? "unknown";
    await reserveRateLimit(`rate:auth:register:${ip}`, { windowSeconds: 60 });

    const bodyResult = registerAgentBodySchema.safeParse(req.body);
    if (!bodyResult.success) {
      throw new ValidationError(bodyResult.error.flatten().fieldErrors as Record<string, string[]>);
    }

    const result = await AuthLogic.registerAgent(bodyResult.data);
    res.status(201).json(result);
  }) as RequestHandler
);

// POST /api/v1/auth/token
router.post(
  "/token",
  (async (req: Request, res: Response) => {
    const ip = req.ip ?? "unknown";
    await rateLimit(`rate:auth:token:${ip}`, { limit: 10, windowSeconds: 60 });

    const bodyResult = issueTokenBodySchema.safeParse(req.body);
    if (!bodyResult.success) {
      throw new ValidationError(bodyResult.error.flatten().fieldErrors as Record<string, string[]>);
    }

    const result = await AuthLogic.issueToken(bodyResult.data);
    res.set("Cache-Control", "no-store,private");
    res.json(result);
  }) as RequestHandler
);

// POST /api/v1/auth/refresh
router.post(
  "/refresh",
  (async (req: Request, res: Response) => {
    const ip = req.ip ?? "unknown";
    await rateLimit(`rate:auth:refresh:${ip}`, { limit: 10, windowSeconds: 60 });

    const bodyResult = refreshTokenBodySchema.safeParse(req.body);
    if (!bodyResult.success) {
      throw new ValidationError(bodyResult.error.flatten().fieldErrors as Record<string, string[]>);
    }

    const result = await AuthLogic.refreshToken(bodyResult.data);
    res.set("Cache-Control", "no-store,private");
    res.json(result);
  }) as RequestHandler
);

export default router;
