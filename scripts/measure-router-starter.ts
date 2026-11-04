/**
 * Development-only latency probe. Never prints inputs, guides, outputs or user IDs.
 * Default: read-only preparation baseline. --generate: temporary synthetic request,
 * real Foundry generation and a cache hit, then delete only that temporary request.
 */
import { readFile } from "node:fs/promises";
import { and, eq } from "drizzle-orm";
import { db, pool } from "../server/db";
import { interactiveGrounding, interactiveItems, knowledgeDocuments, users } from "../shared/schema";
import { activeRouterGuide, readStarter, assertStarterAllowed, generateStarter } from "../server/services/interactives/router-starter-service";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Development-only probe");
  if (process.argv.includes("--migrate")) {
    await pool.query(await readFile("migrations/0013_starter_latency.sql", "utf8"));
    console.log("Applied additive development timing column.");
    return;
  }
  const [user] = await db.select({ id: users.id }).from(users).limit(1);
  if (!user) throw new Error("A development user is required.");
  const now = new Date();
  const synthetic = {
    id: "latency-probe", userId: user.id, interactiveSlug: "automation-router",
    title: "Draft a weekly project update", description: "Use an approved template and non-sensitive fictional notes to draft a weekly project update for human review. Do not send or change records.",
    payload: {
      scores: { taskShape: 1, dataGravity: 1, governance: 1, reuse: 1 },
      unsure: { taskShape: false, dataGravity: false, governance: false, reuse: false },
      consequentialDecision: false, namedOwner: true, gutAnswer: null,
    },
    resultLabel: null, revisitDate: null, demoSet: null, createdAt: now, updatedAt: now,
  };
  if (!process.argv.includes("--generate")) {
    const samples: number[] = [];
    for (let i = 0; i < 5; i++) {
      const start = performance.now();
      assertStarterAllowed(synthetic);
      await activeRouterGuide();
      await readStarter(synthetic, "en");
      samples.push(Math.round(performance.now() - start));
    }
    console.log(JSON.stringify({ probe: "preparation", samplesMs: samples }));
    return;
  }
  const [item] = await db.insert(interactiveItems).values({ ...synthetic, id: undefined }).returning();
  let temporaryGuideId: string | undefined;
  try {
    // An unconfigured fork can use the checked-in full guide for this probe only.
    if (!await activeRouterGuide()) {
      const [guide] = await db.insert(knowledgeDocuments).values({
        name: "Development latency probe", versionLabel: "probe",
        content: await readFile("documents/Orion_Automation_Router_Next_Step_Grounding_Guide.md", "utf8"),
        fileUrl: "", fileType: "md", fileSize: 0, scope: "interactive",
        interactiveSlug: "automation-router", uploadedBy: user.id,
      }).returning();
      temporaryGuideId = guide.id;
      await db.insert(interactiveGrounding).values({ slug: "automation-router", documentId: guide.id, activatedBy: user.id })
        .onConflictDoNothing();
    }
    const generated = await generateStarter(item, "en");
    const cached = await generateStarter(item, "en");
    console.log(JSON.stringify({ probe: "real-foundry", saved: !!generated.plan, cacheReused: generated.plan?.id === cached.plan?.id }));
  } finally {
    await db.delete(interactiveItems).where(eq(interactiveItems.id, item.id));
    if (temporaryGuideId) {
      await db.delete(interactiveGrounding).where(and(
        eq(interactiveGrounding.slug, "automation-router"), eq(interactiveGrounding.documentId, temporaryGuideId),
      ));
      await db.delete(knowledgeDocuments).where(eq(knowledgeDocuments.id, temporaryGuideId));
    }
  }
}
main().catch(() => { console.error("Latency probe failed (details intentionally omitted)."); process.exitCode = 1; })
  .finally(() => pool.end());
