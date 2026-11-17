import type { Express } from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { db } from "../db";
import { ensureAuthenticated } from "../auth";
import { encodeShare } from "@shared/interactives/judgment-boundary/share";
import { finopsJbSessions } from "@shared/schema";
import { content } from "@shared/interactives/judgment-boundary/config";
import { captureRecord, CaptureError, CaptureLimiter, type PreparedCapture } from "../services/interactives/judgment-boundary-service";
import { getUncachableSendGridClient, buildEmailFrom, getEmailBranding } from "../sendgrid";

const limiter = new CaptureLimiter();
export async function reserveCapture(p: PreparedCapture) {
  await db.transaction(async tx => {
    // Serialize recipient/global caps across replicas, not just this process.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(1231701)`);
    const caps = await tx.execute(sql`SELECT
      count(*) FILTER (WHERE created_at > now() - interval '1 hour') AS recent,
      count(*) FILTER (WHERE email = ${p.capture.email ?? null}
        AND created_at > now() - interval '24 hours') AS recipient
      FROM finops_jb_sessions WHERE created_at > now() - interval '24 hours'`);
    const row = caps.rows[0] as {recent: string; recipient: string};
    if (Number(row.recent) >= 100 || (p.capture.sendEmail && Number(row.recipient) >= 3)) {
      throw new CaptureError(429,content.copy.rateError);
    }
    const inserted = await tx.insert(finopsJbSessions).values({
      id:p.capture.requestId, answers:p.result.input,
      decisionsOwnedCount:p.result.decisionsOwned, completedAt:new Date(),
      utmSource:p.utm.utm_source,utmMedium:p.utm.utm_medium,utmCampaign:p.utm.utm_campaign,
      email:p.capture.email || null,company:p.capture.company || null,consent:true,deliveryKey:p.deliveryKey,
    }).onConflictDoNothing().returning({id:finopsJbSessions.id});
    if (!inserted.length) throw new CaptureError(409,content.copy.duplicateError);
  });
}
export function registerJudgmentBoundaryRoutes(app: Express) {
  // Registered after the shared /api/interactives/:slug availability middleware.
  // Deliberately no read/list API and no generic interactive-item persistence.
  app.post("/api/interactives/judgment-boundary/share", ensureAuthenticated, (req,res) => {
    res.setHeader("Cache-Control","private, no-store");
    try {
      return res.json({fragment:encodeShare(req.body?.record)});
    } catch {
      return res.status(400).json({error:content.copy.invalidShare});
    }
  });
  app.post("/api/interactives/judgment-boundary/record",ensureAuthenticated,async (req,res) => {
    res.setHeader("Cache-Control","private, no-store");
    const origin = req.get("origin");
    // Reject cross-origin browser form submissions; do not trust forwarded hosts.
    if ((origin && (()=>{try{return new URL(origin).host !== req.get("host");}catch{return true;}})()) ||
        req.get("sec-fetch-site") === "cross-site" || !req.is("application/json")) {
      return res.status(403).json({error:content.copy.requestError});
    }
    if (Buffer.byteLength(JSON.stringify(req.body ?? {})) > 20000) {
      return res.status(413).json({error:content.copy.captureError});
    }
    const key = createHash("sha256").update(req.ip || req.socket.remoteAddress || "unknown").digest("hex");
    if (!limiter.take(key)) return res.status(429).json({error:content.copy.rateError});
    try {
      const result = await captureRecord(req.body,{
        reserve:reserveCapture,
        send: async (p,message) => {
          const {client,fromEmail} = await getUncachableSendGridClient();
          const branding = await getEmailBranding();
          await client.send({
            to:p.capture.email!,from:await buildEmailFrom(fromEmail),
            subject:message.subject,text:message.text,
            html:`${branding.headerHtml}<div style="padding:24px;font-family:Arial,sans-serif;color:#222">${message.html}</div>${branding.footerHtml}`,
            trackingSettings:{clickTracking:{enable:false,enableText:false},openTracking:{enable:false}},
          });
        },
      });
      return res.status(201).json(result);
    } catch (error) {
      if (error instanceof CaptureError) return res.status(error.status).json({error:error.message});
      if (error instanceof z.ZodError || (error instanceof Error &&
          [content.copy.validationError,content.copy.invalidShare].includes(error.message))) {
        return res.status(400).json({error:content.copy.captureError});
      }
      console.error("[judgment-boundary] consented save failed");
      return res.status(503).json({error:content.copy.requestError});
    }
  });
}
