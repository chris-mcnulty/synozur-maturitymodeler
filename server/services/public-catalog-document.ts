import { and, asc, eq } from "drizzle-orm";
import { db } from "../db";
import { academies, courses, models } from "@shared/schema";
import { escapeHtml } from "./interactive-public-content";
import { applyPublicPageDocument, type PublicPage } from "./public-page-document";

type Kind = "assessment" | "course" | "academy";
type Target = { kind: Kind; slug?: string };
const reserved = new Set([
  "auth", "forgot-password", "reset-password", "verify-email", "oauth", "complete-profile",
  "help", "changelog", "support", "my-courses", "interactives", "finops",
  "assessment", "results", "me", "profile", "insights", "admin", "api", "assets",
]);

export function publicCatalogTarget(url: string): Target | null {
  const path = url.split(/[?#]/, 1)[0].replace(/\/$/, "") || "/";
  if (path === "/") return { kind:"assessment" };
  if (path === "/courses") return { kind:"course" };
  if (path === "/academies") return { kind:"academy" };
  const detail = path.match(/^\/(courses|academies)\/([a-zA-Z0-9_-]+)$/);
  if (detail) return {kind:detail[1] === "courses" ? "course" : "academy",slug:detail[2]};
  const model = path.match(/^\/([a-zA-Z0-9_-]+)$/);
  return model && !reserved.has(model[1]) ? {kind:"assessment",slug:model[1]} : null;
}

const directory = (kind: Kind) => kind === "course" ? "/courses" : kind === "academy" ? "/academies" : "/";
const label = (kind: Kind) => kind === "course" ? "Courses" : kind === "academy" ? "Academies" : "Assessments";
const detailPath = (kind: Kind, slug: string) => `${kind === "assessment" ? "" : directory(kind)}/${encodeURIComponent(slug)}`;
const p = (text: string) => `<p>${escapeHtml(text)}</p>`;

/** Only selects published public marketing fields, never questions, lessons or learner records. */
export async function getPublicCatalogPage(url: string): Promise<PublicPage | null> {
  const target = publicCatalogTarget(url);
  if (!target) return null;
  const {kind,slug} = target;
  let rows: Array<{slug:string; title:string; description:string; summary?:string|null; time:string|null}>;
  if (kind === "assessment") {
    rows = await db.select({
      slug:models.slug,title:models.name,description:models.description,time:models.estimatedTime,
    }).from(models).where(and(eq(models.status,"published"),eq(models.visibility,"public"),
      slug ? eq(models.slug,slug) : undefined)).orderBy(asc(models.name));
  } else if (kind === "course") {
    const data = await db.select({
      slug:courses.slug,title:courses.title,description:courses.description,
      summary:courses.summary,minutes:courses.estimatedMinutes,
    }).from(courses).where(and(eq(courses.status,"published"),eq(courses.visibility,"public"),
      slug ? eq(courses.slug,slug) : undefined)).orderBy(asc(courses.title));
    rows = data.map(({minutes,...row}) => ({...row,time:minutes == null ? null : `${minutes} minutes`}));
  } else {
    const data = await db.select({
      slug:academies.slug,title:academies.title,description:academies.description,
      summary:academies.summary,minutes:academies.estimatedMinutes,
    }).from(academies).where(and(eq(academies.status,"published"),eq(academies.visibility,"public"),
      slug ? eq(academies.slug,slug) : undefined)).orderBy(asc(academies.title));
    rows = data.map(({minutes,...row}) => ({...row,time:minutes == null ? null : `${minutes} minutes`}));
  }
  const navigation = '<nav><a href="/">Assessments</a> · <a href="/courses">Courses</a> · <a href="/academies">Academies</a> · <a href="/interactives">Interactives</a></nav>';
  if (!slug) {
    const title = `Public ${label(kind)}`;
    const description = kind === "assessment"
      ? "Explore Orion’s public assessments. Read each introduction and choose an assessment to begin."
      : kind === "course" ? "Explore Orion’s public courses and training. Read course descriptions, then sign in to enroll."
      : "Explore Orion’s public academies: learning sequences that bring related training together.";
    return {path:directory(kind),title:`${title} | Orion by Synozur`,description,
      body:`<main>${navigation}<h1>${title}</h1>${p(description)}
      ${rows.map(row => `<section><h2><a href="${escapeHtml(detailPath(kind,row.slug))}">${escapeHtml(row.title)}</a></h2>
        ${p(row.summary || row.description)}${row.time ? p(`Estimated time: ${row.time}`) : ""}</section>`).join("") || p("No public items are currently available.")}
      ${p("Only published, publicly available items are listed here. JavaScript is needed for the full learning and assessment experience.")}</main>`};
  }
  const row = rows[0];
  if (!row) {
    // Identical generic response for a missing, unpublished or restricted slug.
    return {path:detailPath(kind,slug),title:"Page unavailable | Orion",indexable:false,
      description:"Browse Orion’s public assessments, courses, academies and interactive tools.",
      body:`<main>${navigation}<h1>Page unavailable</h1>${p("This item is not currently available to the public.")}</main>`};
  }
  const action = kind === "assessment"
    ? "Read this introduction, then use the online assessment to begin. JavaScript is needed to answer questions and use the assessment. Results access follows this assessment’s account and sharing settings."
    : kind === "course" ? "Sign in to enroll, work through the course and record your learning progress. JavaScript is needed for the learning experience."
    : "Open this academy in the app to explore its learning sequence. Access to each linked course follows that course’s own publication and audience settings.";
  return {path:detailPath(kind,row.slug),title:`${row.title} | Orion by Synozur`,
    description:row.summary || row.description || `Explore this public ${kind} in Orion.`,
    body:`<main>${navigation}<h1>${escapeHtml(row.title)}</h1>
    ${row.summary ? p(row.summary) : ""}${p(row.description)}
    ${row.time ? p(`Estimated time: ${row.time}`) : ""}
    <h2>How to get started</h2>${p(action)}</main>`};
}

export async function publicCatalogDocument(html: string, url: string): Promise<string> {
  const page = await getPublicCatalogPage(url);
  return page ? applyPublicPageDocument(html,page) : html;
}
