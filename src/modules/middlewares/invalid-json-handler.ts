import type { ErrorRequestHandler } from "express";
import { endpointBadRequest } from "../../../helper/endpoint_helper.js";

const CONTEXT_CHARS = 20;

// Keep the JSON structure but hide values (may contain passwords, emails, tokens...)
function maskValues(text: string): string {
  return text
    .replace(/\p{L}/gu, "a")
    .replace(/\p{N}/gu, "9")
    .replace(/[\r\n\t]/g, " ");
}

function describeSyntaxProblem(err: any) {
  const body: string = typeof err.body === "string" ? err.body : "";
  const match = /position (\d+)/.exec(err.message ?? "");
  const position = match ? Number(match[1]) : null;
  const preview =
    position === null
      ? maskValues(body.slice(0, CONTEXT_CHARS * 2))
      : `${maskValues(
          body.slice(Math.max(0, position - CONTEXT_CHARS), position),
        )}<HERE>${maskValues(body.slice(position, position + CONTEXT_CHARS))}`;
  return { position, bodyLength: body.length, maskedPreview: preview };
}

/**
 * Must be registered right after the JSON body parser.
 * Logs metadata (never the raw body) to trace malformed payloads, then replies 400.
 */
export const invalidJsonHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (err?.type !== "entity.parse.failed") return next(err);

  const h = req.headers;
  console.warn(
    "[invalid-json]",
    JSON.stringify({
      at: new Date().toISOString(),
      method: req.method,
      path: req.originalUrl.split("?")[0],
      requestId: h["x-request-id"],
      contentType: h["content-type"],
      contentLength: h["content-length"],
      userAgent: h["user-agent"],
      origin: h["origin"],
      referer: h["referer"],
      forwardedFor: h["x-forwarded-for"],
      realIp: h["x-real-ip"],
      remoteAddress: req.socket.remoteAddress,
      hasAuthorization: Boolean(h["authorization"]),
      ...describeSyntaxProblem(err),
    }),
  );

  return endpointBadRequest(res, "Invalid JSON payload");
};
