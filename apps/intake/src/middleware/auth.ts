import { Request, Response, NextFunction, RequestHandler } from "express";
import { verifyAccessToken } from "../plugins/jwt";
import { UnauthorizedError } from "../errors";

export const requireAgentAuth: RequestHandler = (async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    throw new UnauthorizedError("Missing or invalid Authorization header");
  }

  try {
    const { agentId } = await verifyAccessToken(header.slice(7));
    (req as any).agentId = agentId;
    next();
  } catch {
    throw new UnauthorizedError("Invalid or expired token");
  }
}) as RequestHandler;
