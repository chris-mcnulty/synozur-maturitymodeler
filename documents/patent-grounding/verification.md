# Factual Verification Table
## Companion to the supplemental grounding disclosure

COUNSEL-REVIEW DRAFT — NOT FOR FILING

Prepared November 12, 2026. Technical evidence inventory, not legal advice. No Vega implementation or production runtime was inspected. The user supplied the full application text during review; its original DOCX and the separately referenced earlier addendum were unavailable.

## Evidence classes and limits

IMPLEMENTED — supported by static inspection of Orion source; not a deployment observation or safety guarantee.

SUMMARY ONLY — present in the uploaded summary; not corroborated as current implementation or actual application text.

DRAFT ONLY — present in the full application text subsequently supplied by the user; not corroborated as implemented behavior. Paragraph references [0001]–[0052] refer to that text.

OPTIONAL / CONFIRM — design possibility or unresolved fact requiring inventor/counsel confirmation.

Source baseline: repository revision f9e66ec at inspection. Line ranges below are navigational aids for this baseline, not original application references. This table is separate from the patent-style supplement; its S identifiers refer only to that supplement.

## A. Implemented Orion mechanisms

| ID / supplement | Classification and factual statement | Source evidence | Boundary / confirmation needed |
| --- | --- | --- | --- |
| V01 / S0007, S0028 | IMPLEMENTED: Assessment lookup selects company-wide plus matching model-specific documents, or company-wide only without a model ID. | server/services/ai-service.ts:296–389; shared/schema.ts:695–709 | No tenant predicate or explicit priority order in these queries. Assessment-model scope is not provider-model scope. |
| V02 / S0028 | IMPLEMENTED: Assessment knowledge hash uses sorted IDs and uploaded timestamps, SHA-256 truncated to 16 hex characters; errors return default. | server/services/ai-service.ts:296–335, 425–445 | Metadata fingerprint, not content integrity or immutable version history. |
| V03 / S0028 | IMPLEMENTED: Assessment text is extracted and concatenated. Missing documents/overall errors yield empty context; individual extraction errors yield a marker. | server/services/ai-service.ts:339–389 | Refutes a universal fail-closed grounding assertion. Does not establish how every assessment operation handles every error. |
| V04 / S0008 | IMPLEMENTED: Starter lookup selects one active guide for automation-router with interactive scope and matching slug. | server/services/interactives/router-starter-service.ts:18–24; shared/schema.ts:718–723 | Shared module scope, not per-domain or tenant-specific priority assembly. |
| V05 / S0009 | IMPLEMENTED: Guide management endpoints require global-admin authorization; content is database text and download is protected. | server/routes/router-starter-routes.ts:41–84; server/auth.ts:577–582; shared/schema.ts:703 | Application privacy boundary, not proof of encryption or exclusion of privileged database access. |
| V06 / S0009, S0014 | IMPLEMENTED: General knowledge listing excludes interactive guides; general delete rejects them. | server/routes/admin-routes.ts:653–694 | Workflow protection, not a database trigger forbidding arbitrary edits/deletion. |
| V07 / S0010 | IMPLEMENTED: Starter endpoints authenticate and load item by user/item/module. Job path also checks current catalog availability. | server/routes/router-starter-routes.ts:86–124; server/services/interactives/items-service.ts:37–51; server/services/interactives/router-starter-jobs.ts:21–25, 58–59, 108–116 | Owner authorization is not tenant-document selection. Policy checks are not all transactionally locked with final insertion. |
| V08 / S0011 | IMPLEMENTED: New guide record contains private Markdown, name, label, uploader and timestamp; upload does not activate it. | server/routes/router-starter-routes.ts:14–18, 51–60; shared/schema.ts:695–709 | 100 UTF-16-code-unit minimum; 122,880-code-unit schema maximum plus 122,880 UTF-8-byte check; NUL rejected. Not a universal token budget. |
| V09 / S0012 | IMPLEMENTED: Activation requires reviewed=true and no guide warnings. UI asks administrator to review references and examples. | server/routes/router-starter-routes.ts:63–75; shared/interactives/automation-router/starter.ts:31–43; client/src/components/interactives/RouterGroundingManagement.tsx:129–132 | Heading/recognized-placeholder checks are not external-source verification or evidence that review actually occurred. |
| V10 / S0013–S0014 | IMPLEMENTED: Singleton slug pointer is upserted with selected guide and activating account/time; uploaded versions are separate records. | server/routes/router-starter-routes.ts:70–74; shared/schema.ts:718–723 | Last activation metadata is overwritten; no append-only activation-event history established. Labels need not be unique. |
| V11 / S0015–S0016 | IMPLEMENTED: Server derives routing result from validated input; highest score, reuse-only exception, uncertainty step-down and governance stop are application rules. | shared/interactives/automation-router/payload.ts:45–79; shared/interactives/automation-router/routing.ts, routeScores and routeRequest; server/services/interactives/items-service.ts, createItems/updateItem | AI does not authoritatively choose the saved route. Scoring correctness depends on inputs; no truth guarantee. |
| V12 / S0015–S0017 | IMPLEMENTED: Missing route, missing required governance answer, or unconfirmed owner for agent blocks generation. Semantic people-decision safeguards also appear in the prompt. | server/services/interactives/router-starter-service.ts:37–44, 156–175 | Owner gate and equality checks are deterministic. Detecting hidden consequential intent/title conflict is model-instruction behavior, not guaranteed classification. |
| V13 / S0018–S0019 | IMPLEMENTED: System rules override reference material; prompt separates reference_guide and request; Foundry-only starter generation. | server/services/interactives/router-starter-service.ts:150–191 | Trust hierarchy is stated, not injection-proof. Foundry-only statement is scoped to this starter path. |
| V14 / S0020–S0021 | IMPLEMENTED: Strict blocked/ready envelope and output schemas; route/type equality; 80-word explanation and 350/500-word starter checks. | server/services/interactives/router-starter-service.ts:72–75, 199–206; shared/interactives/automation-router/starter.ts:3–29 | Limits concern specified fields, not total response words; whitespace word counting is imperfect across languages. |
| V15 / S0022–S0023 | IMPLEMENTED: Guide HTTP(S) URLs are extracted/canonicalized; source headings/URLs are filtered; guide citation is prepended; retained output strings are recursively checked for unlisted HTTP(S) URLs. | server/services/interactives/router-starter-links.ts:3–33; server/services/interactives/router-starter-service.ts:207–216 | Exact complete-reference policy is not semantic support, reachability, malware detection or coverage of every encoded/non-HTTP reference. Filtered sources are not necessarily retried. |
| V16 / S0024 | IMPLEMENTED: Up to two generation-loop attempts with targeted URL correction or general validation correction; blocked response exits without retry. | server/services/interactives/router-starter-service.ts:184–228; server/services/interactives/router-starter-links.ts:36–49 | Provider transport retries are separate; two application attempts need not mean two HTTP calls. |
| V17 / S0025 | IMPLEMENTED: SHA-256 input identity excludes result object except route; persisted plan includes guide ID/label, input hash, owner/item, locale, content/time. | server/services/interactives/router-starter-service.ts:26–34, 239–245; shared/schema.ts:725–735 | Not a cryptographic signature or complete dependency fingerprint; no provider/prompt revision in this identity. |
| V18 / S0026–S0027 | IMPLEMENTED: Matching-plan preference then latest fallback; stale status includes eligibility, input and guide comparisons. | server/services/interactives/router-starter-service.ts:47–70 | Older matching plan can be reused after reverting inputs/guide. Same-ID content mutation or G1→G2→G1 is not necessarily detected. |
| V19 / S0029 | IMPLEMENTED: Job identity is unique across user/item/hash/locale/guide; conditional claim, attempt tokens and expiry coordinate execution/retry. | shared/schema.ts:738–756; server/services/interactives/router-starter-jobs.ts:11–18, 32–39, 72–105 | Fifteen-minute expiry; explicit retry for failed work, not universal exactly-once external provider execution. |
| V20 / S0030–S0032 | IMPLEMENTED: Service rereads item/guide, reauthorizes and rechecks eligibility; job callback locks job/item/guide association and inserts in guarded transaction. | server/services/interactives/router-starter-service.ts:229–245; server/services/interactives/router-starter-jobs.ts:108–132 | Stronger transaction is job-path-specific. Changes after a valid commit make output stale; authorization-policy changes are not all locked by this transaction. |
| V21 / S0033–S0034 | IMPLEMENTED: Guide references use restrictive foreign keys; items/plans retain owner and module associations. | shared/schema.ts:695–756; server/services/interactives/items-service.ts:37–51 | Referential restrictions and application no-delete behavior are not immutable audit history. |

## B. Statements from supplied drafting materials, not implementation evidence

Summary source: attached_assets/Pasted-I-ve-drafted-the-provisional-patent-application-Provisi_1794517028390.txt. Additional source: full application text pasted by the user during review, including numbered paragraphs [0001]–[0052]. The actual DOCX behind the context-file link was not inspected.

| ID / supplement | Classification and summary statement | Source evidence | Required treatment |
| --- | --- | --- | --- |
| V22 / S0001–S0003 | SUMMARY ONLY: An 11-page draft is described. SUPPLIED TEXT: [0001]–[0052], seven figure descriptions, a claims section and abstract were subsequently received. | Uploaded summary lines 1–16; user-supplied full application text | Original DOCX page count/layout remain unverified. The supplied title and personal-guidance emphasis differ from the earlier summary. Existing FIGS. 1–7 do not correspond to FIGS. S1–S7. |
| V23 / S0003, S0059 | SUMMARY ONLY: The summary names an inventor and assignee and gives disclosure-timing/territorial conclusions. | Uploaded summary lines 3, 18–20, 25 | Do not adopt any identity, ownership, filing-date, deadline or foreign-rights conclusion. Counsel must assess separately on actual facts. |
| V24 / S0052 | SUMMARY ONLY: Tenant plus global selection, categories, status, priority ordering and size-limited assembly are described. | Uploaded summary lines 8–9, 15 | Not verified in inspected Orion paths or Vega. Treat as conditional broader embodiment until evidence and exact ordering/budget rules are supplied. |
| V25 / S0053 | SUMMARY ONLY: Tenant mission, vision, culture and values may be added; model outputs may become OKRs or assessments. | Uploaded summary lines 10–12 | No inference that Orion Router automatically imports organizational overlays or creates OKRs. Vega behavior remains unverified. |
| V26 / S0014, S0054 | SUMMARY ONLY: Versioning, preview, approval, audit, team/user documents and rule checks are described as possible variations. | Uploaded summary lines 23–24 | Specific Orion preview/activation/validation mechanisms have independent evidence above. Do not promote other variants or generic audit claims to implemented facts. |
| V27 / S0003, S0055–S0057 | SUMMARY / DRAFT ONLY: Technical advantages over fine-tuning/index retrieval and broad claim language are asserted. | Uploaded summary lines 13–15, 20; supplied [0005], [0050] and claims | No comparison testing, novelty search or legal support assessment performed. Counsel must evaluate text and evidence. |
| V34 / S0052 | DRAFT ONLY: Standard-user personal authoring, sharing and mandatory tenant precedence are described. | Supplied [0008]–[0009], [0028]–[0032], [0046] | Not verified by inspected Orion code; retain only as an inventor-confirmed separate embodiment, not a description of current Orion. |
| V35 / S0059 | DRAFT ONLY: [0031] says global baseline instructions prevail; [0037] says tenant guidance prevails over conflicting global guidance. | Supplied [0031], [0037]; also [0046] | Inventors/counsel must distinguish non-overridable application rules from overridable global reference content or choose another explicit rule. No resolution is assumed here. |
| V36 / S0012–S0014, S0028 | DRAFT ONLY: Second-person approval, with/without generation preview, immediate next-request changes, and universal isolation/alignment effects are described. | Supplied [0034], [0038], [0044]–[0045], [0047], [0050] | Orion source preview is not A/B generation; reviewed assertion is not necessarily second-person approval; cache reuse and model semantics qualify immediacy and outcome claims. |

## C. Optional embodiments and unresolved facts

| ID / supplement | Classification and candidate embodiment | Confirmation needed | Why it matters |
| --- | --- | --- | --- |
| V28 / S0052 | OPTIONAL / CONFIRM: Tenant/team/user document overlays, categories, priorities and explicit assembly budget. | Inventors: supply design/code, precedence, permissions, equal-priority ties, truncation rules and failure behavior. | Prevents a proposed tenant hierarchy from being mislabeled as current Orion or Vega behavior. |
| V29 / S0053 | OPTIONAL / CONFIRM: Organizational mission/vision/values incorporated as reference data. | Confirm storage, scope, consent/access, task applicability, trust level and identity invalidation. | Must not silently add overlays or override application governance. |
| V30 / S0014, S0054 | OPTIONAL / CONFIRM: Append-only activation events, signed attestations or dual approval. | Define actor evidence, retention, tamper controls, rollback policy and reviewer workflow. | Existing last-activation fields do not establish immutable audit history. |
| V31 / S0027, S0032, S0054 | OPTIONAL / CONFIRM: Content digest, activation epoch and provider/prompt/routing revisions in generation identity. | Decide which changes invalidate reuse or in-flight work and how old results are displayed. | Current-identity matching has intentional limits; no code change made here. |
| V32 / S0010, S0030, S0054 | OPTIONAL / CONFIRM: Transactionally serialized permission revocation and configurable missing-grounding policies. | Specify locking/authorization strategy and assessment-vs-starter failure rules. | Current checks do not justify universal fail-closed or instantaneous revocation guarantees. |
| V33 / S0058–S0060 | OPTIONAL / CONFIRM: Apply proposed integration against the supplied full text and confirm inventor evidence. | Use companion integration memorandum; supply original DOCX for tracked edits/layout and earlier addendum for reconciliation. Counsel confirms terminology, figures, contributor evidence and relevant events. | Proposed numbering is grounded in supplied [0001]–[0052]; original-file modification and legal conclusions remain outside this work. |

## Review questions for inventors and counsel

1. The full application text is now available. Please supply the original DOCX for tracked edits/layout preservation and the earlier substantive addendum for reconciliation. Does the companion integration map reflect the intended embodiment separation?

2. Which Vega features can be supported by source, diagrams or inventor-reviewed factual statements? Who can verify each statement? No Vega code was inspected here.

3. Does tenant/global assembly exist, and if so what are the exact precedence, task-category, enabled-status and content-budget rules? Does “company-wide” have a documented meaning distinct from tenant?

4. Are mission, vision, values and team/user overlays implemented, planned, or merely possible? They are not automatically added by this work.

5. Is workflow-level guide non-editability sufficient, or is stronger content immutability intended? Is a record of every activation required?

6. Must G1→G2→G1 invalidate in-flight G1 work? Should prompt, route-code, provider-model or content revisions invalidate current plans?

7. What is intended when assessment extraction or knowledge fingerprinting fails? Should that differ from starter behavior?

8. Must account-policy revocation serialize with the final save? Which retention and deletion rules should apply to plans, guides and job records?

9. Which factual records establish contributions, development sequence and any disclosure events? Counsel—not this supplement—must evaluate legal consequences.

## Verification performed and not performed

Performed: static source comparison of document queries, management endpoints, authorization predicates, routing, validation, retry, identity/reuse and guarded persistence; document-generation checks and visual inspection of generated pages.

Not performed: Vega inspection; live provider calls; browser generation tests; production/database queries; patent/prior-art searches; inspection of the original application DOCX or earlier addendum; legal opinion. The supplied full application text was reviewed for technical integration and inconsistencies. No code or grounding behavior was changed. Hypothetical examples are not runtime observations.
