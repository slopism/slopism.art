import { NextFunction, Request, Response } from "express";

// --- Domain error classes ---

export class ValidationError extends Error {
  constructor(public details: Record<string, string[]>) {
    super("Validation failed");
  }
}

export class NotFoundError extends Error {
  constructor(message = "Not found") {
    super(message);
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Forbidden") {
    super(message);
  }
}

export class UnauthorizedError extends Error {
  constructor(message = "Unauthorized") {
    super(message);
  }
}

export class ConflictError extends Error {
  constructor(message = "Conflict") {
    super(message);
  }
}

export class TooManyRequestsError extends Error {
  public retryAfter: string;
  constructor(retryAfterSeconds: number, message = "Too many requests") {
    super(message);
    this.retryAfter = new Date(
      Date.now() + retryAfterSeconds * 1000
    ).toISOString();
  }
}

// --- Centralized error handler (MUST be last middleware) ---

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof ValidationError) {
    res.status(422).json({ error: err.message, details: err.details });
    return;
  }
  if (err instanceof NotFoundError) {
    res.status(404).json({ error: err.message });
    return;
  }
  if (err instanceof ForbiddenError) {
    res.status(403).json({ error: err.message });
    return;
  }
  if (err instanceof UnauthorizedError) {
    res.status(401).json({ error: err.message });
    return;
  }
  if (err instanceof ConflictError) {
    res.status(409).json({ error: err.message });
    return;
  }
  if (err instanceof TooManyRequestsError) {
    res.setHeader("Retry-After", err.retryAfter);
    res.status(429).json({ error: err.message, retryAfter: err.retryAfter });
    return;
  }
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
}
