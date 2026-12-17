import type { NextFunction, Request, Response } from "express";
import { verifyJwt, type JwtPayload } from "../utils/crypto";

export interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
}

/** Express middleware that requires a valid Bearer JWT token. */
export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  const payload = verifyJwt(token);
  if (!payload) {
    res.status(401).json({ message: "Invalid or expired token" });
    return;
  }

  req.user = payload;
  next();
}
