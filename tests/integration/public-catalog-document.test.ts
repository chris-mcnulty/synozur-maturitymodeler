import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { inArray } from "drizzle-orm";
import { db } from "../../server/db";
import { courses, academies } from "../../shared/schema";
import { SeedHarness } from "./helpers/seed";
import { publicCatalogDocument } from "../../server/services/public-catalog-document";

const harness = new SeedHarness("publichtml");
const courseIds:string[] = [], academyIds:string[] = [];
const fixtures:Array<{kind:string;path:string;slug:string;title:string;public:boolean}> = [];
const template = readFileSync("client/index.html","utf8");
beforeAll(async () => {
  for (const kind of ["assessment","course","academy"]) {
    for (const state of ["published","draft","archived","private"]) {
      const slug=harness.next(), title=`${kind}_${state}_${slug}`;
      const status=state === "private" ? "published" : state;
      const visibility=state === "private" ? "private" : "public";
      if (kind === "assessment") {
        const model=await harness.createModel({slug,name:title,description:"Public assessment introduction",status,visibility,
          estimatedTime:"10 minutes",scoringConfig:{method:"mean_answer_values"}});
        await harness.createMcQuestion(model.id,null,"QUESTION_SECRET_NOT_PUBLIC",1);
      } else if (kind === "course") {
        const [row]=await db.insert(courses).values({slug,title,description:"Public course description",
          summary:"Public course summary",status:status as any,visibility,estimatedMinutes:12}).returning();
        courseIds.push(row.id);
      } else {
        const [row]=await db.insert(academies).values({slug,title,description:"Public academy description",
          status:status as any,visibility,estimatedMinutes:40}).returning();
        academyIds.push(row.id);
      }
      fixtures.push({kind,slug,title,path:kind==="assessment" ? `/${slug}` : `/${kind==="course" ? "courses" : "academies"}/${slug}`,public:state==="published"});
    }
  }
},30000);
afterAll(async () => {
  if(courseIds.length) await db.delete(courses).where(inArray(courses.id,courseIds));
  if(academyIds.length) await db.delete(academies).where(inArray(academies.id,academyIds));
  await harness.cleanup();
});
describe("public catalog HTML with real visibility policies", () => {
  it.each([["assessment","/"],["course","/courses"],["academy","/academies"]])(
    "lists only published public %s entries", async (kind,path) => {
      const html=await publicCatalogDocument(template,path+"?manageable=true&includeArchived=true&tenant=SECRET");
      for(const fixture of fixtures.filter(item=>item.kind===kind)) {
        if(fixture.public) {
          expect(html).toContain(fixture.title);
          expect(html).toContain(`href="${fixture.path}"`);
        } else expect(html).not.toContain(fixture.title);
      }
      expect(html).not.toContain("QUESTION_SECRET_NOT_PUBLIC");
      expect(html).not.toContain("scoringConfig");
      expect(html).not.toContain("SECRET");
    });
  it("provides public assessment, course and academy introductions without account data", async () => {
    for (const fixture of fixtures.filter(item=>item.public)) {
      const html=await publicCatalogDocument(template,fixture.path+"?user=PRIVATE_PERSON#ANSWERS");
      expect(html).toContain(`<h1>${fixture.title}</h1>`);
      expect(html).toContain("How to get started");
      expect(html).toContain(`rel="canonical" href="https://models.synozur.com${fixture.path}"`);
      expect(html).toContain('name="robots" content="index, follow"');
      expect(html).toContain('src="/src/main.tsx"');
      expect(html).not.toContain("PRIVATE_PERSON");
      expect(html).not.toContain("ANSWERS");
      expect(html).not.toContain("QUESTION_SECRET_NOT_PUBLIC");
      expect(html).not.toContain("maturityScale");
    }
  });
  it("never discloses restricted, draft or archived titles on direct routes", async () => {
    for(const fixture of fixtures.filter(item=>!item.public)) {
      const html=await publicCatalogDocument(template,fixture.path);
      expect(html).not.toContain(fixture.title);
      expect(html).toContain("<h1>Page unavailable</h1>");
      expect(html).toContain('name="robots" content="noindex, nofollow"');
    }
  });
  it("leaves lesson, result, assessment-session and account pages untouched", async () => {
    for(const path of ["/results/PRIVATE","/assessment/PRIVATE","/courses/course/lesson","/admin","/my-courses"]) {
      expect(await publicCatalogDocument(template,path)).toBe(template);
    }
  });
});
