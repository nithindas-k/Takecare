import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../configs/env";
import { JWTPayload } from "../types/auth.type";

/**
 * Attaches req.user when a valid Bearer JWT is present.
 * Leaves req.user undefined for guests or invalid/expired tokens.
 */
export const optionalAuthMiddleware = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : undefined;

    if (!token) {
      req.user = undefined;
      next();
      return;
    }

    const decoded = jwt.verify(token, env.ACCESS_TOKEN_SECRET) as JWTPayload;
    req.user = decoded;
  } catch {
    req.user = undefined;
  }
  next();
};
