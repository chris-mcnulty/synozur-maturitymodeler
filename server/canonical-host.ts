import type { RequestHandler } from "express";
import { PUBLIC_SITE_ORIGIN } from "@shared/site";

/**
 * Use the actual Host, not caller-controlled forwarded-host headers. Keep the
 * destination fixed and preserve the encoded path/query without reparsing it.
 * Run before sessions, authentication, routes, and body parsers.
 */
export function canonicalHostRedirect(environment = process.env.NODE_ENV): RequestHandler {
  return (req, res, next) => {
    if (environment !== "production" ||
        !/^models\.synozur\.com\.?(?::\d+)?$/i.test(req.headers.host ?? "")) {
      return next();
    }
    const path = req.originalUrl.startsWith("/") ? req.originalUrl : req.url;
    res.redirect(308, `${PUBLIC_SITE_ORIGIN}${path.startsWith("/") ? path : "/"}`);
  };
}
