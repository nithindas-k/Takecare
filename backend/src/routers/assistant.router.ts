import { Router } from "express";
import rateLimit from "express-rate-limit";
import { optionalAuthMiddleware } from "../middlewares/optional-auth.middleware";
import {
  handleAssistantMessage,
  handleAssistantTts,
} from "../controllers/assistant.controller";

const router = Router();

const assistantRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message:
      "Too many requests to the assistant. Please wait a minute and try again.",
  },
});

router.post(
  "/",
  assistantRateLimiter,
  optionalAuthMiddleware,
  handleAssistantMessage
);

router.post(
  "/tts",
  assistantRateLimiter,
  optionalAuthMiddleware,
  handleAssistantTts
);

export default router;
