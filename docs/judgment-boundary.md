# Who Decides? Judgment Boundary Builder

**Documentation release:** Orion 3.3 · November 21, 2026. Public introductions now include readable initial HTML and page-specific metadata when the tool is available anonymously. This does not expose saved records or change the interactive's account gates.

## Release readiness

- Public route: `/finops/judgment-boundary`.
- Availability, audience, ordering and display overrides use **Admin → Interactives**.
  The default is published/everyone. Availability also gates direct capture APIs.
- Content release **2026-12-03.1** configures all four resource destinations.
  The user-supplied worksheet landing page,
  `https://www.synozur.com/white-papers/ai-control-decisions-worksheet`,
  returned HTTP 200 when checked for this release. New Decision Records show
  **Get the 17-question AI Control Decisions Worksheet.** as a clickable resource.
  Admin → Interactives now reports **All destinations configured.**
- The existing `https://www.synozur.com/contact` destination was reused for
  **Talk to Synozur** after checking the existing landing-page link and its HTTP
  response.
- The user supplied the FinOps maturity assessment destination:
  `https://orion.synozur.com/finops-for-ai`. It returned HTTP 200 and is configured
  for new records. Older shared records retain their original release.
- The user supplied the white-paper landing page:
  `https://www.synozur.com/white-papers/where-the-operating-model-meets-the-budget`.
  It returned HTTP 200 and is configured for new records. Older shared records
  retain their original release.
- `statusVerifiedAsOf` is the supplied content date **2026-11-17**, not an
  independent verification of Microsoft's current products or settings.
- Nothing in this task publishes the app.

## Moving from development to production

**Worksheet rollout:** resource destinations are bundled, versioned application
content, not editable Admin or production database settings. After approval and
merge, the application must be published (or republished if already live) for
production to serve this worksheet release. This link-only change needs no
database edit or migration. Production deployment requires the user's separate
confirmation and is not performed by this task.

Only new records use the released worksheet destination. Existing shared records
retain their pinned content versions and original resource destinations, including
the unavailable worksheet in earlier releases. Publishing does not rewrite them;
start a new record to use the released resources. Permitted campaign forwarding
(`utm_source`, `utm_medium`, `utm_campaign`) and safe new-tab links are unchanged.

This is application functionality, not an assessment model or database-authored
course. There is no `.model` export/import step. Merge and release the application
code, including its content JSON and retained versions. Apply the additive SQL
migration to the existing production database through the approved release
process before enabling capture **on an initial installation only**. That setup
is separate from this worksheet-only release. Do not copy development session/contact data.

Interactive publication/audience/order overrides are independent database
settings: check them in production under Admin → Interactives. When there is no
stored override, this tool defaults to published and everyone. Existing overrides
are respected and never replaced by setup. SendGrid uses the existing production
connection; no new credentials or email service are introduced.

## Content releases

All module copy, definitions, choices, guidance, rule conditions and CTA
destinations are in `shared/interactives/judgment-boundary/content.json`.
`contentSchema` validates it at import time and in tests.

Before editing a released file:

1. Edit `content.json`, increment its content version and keep stable IDs.
2. Run `npx tsx scripts/release-judgment-content.ts` to append its immutable
   snapshot to `versions.json`. Existing versions cannot be overwritten.
3. Run `npm run check`, `npm test` and `npm run build`.

An invariant rejects changes made without incrementing the content version.
Do not replace archived versions with new wording or links. A saved/shared
record pins its content version, rule version and original date. Shared results
are recomputed from strictly validated inputs; clients cannot supply counts,
guidance or HTML. The rule format currently supports rule version `1`.

## Privacy and storage

Flow answers and contact drafts exist in React memory only. There is no draft
API, localStorage, sessionStorage, automatic account save or marketing opt-in.
Working through the flow and viewing the result require no login. Saving,
sharing, PDF download, printing and emailing results require sign-in. Use is
subject to Orion's terms and privacy disclosures, including the disclosed use
of email for marketing; this does not mean the module automatically sends
marketing campaigns.

The share review starts custom processes with neutral labels and previews the
entire non-contact record. Review and confirmation are required before copying.
Contact fields are allowlist-excluded. Encoding is **not encryption**: anyone
holding the link can decode its reviewed answers.

For direct tool visits, an early same-origin script transfers incoming fragments
and allowlisted UTMs into memory, then clears the query and fragment before
optional page trackers run. This page omits the HubSpot embed and Google Fonts
links, using Orion's locally hosted Avenir instead; catalog links use
a fresh document rather than inheriting its form collector. The optional form
also explicitly opts out of non-HubSpot form collection. Other Orion pages keep
their existing tracking. Only the specified `jb_*` events are emitted by the
module. Their payloads override URL/referrer/title and include no free text,
company, email, answers or share URL. Tracker absence/failure is non-fatal.

`POST /api/interactives/judgment-boundary/record` is the only persistence
operation. It requires explicit consent and a complete valid record. It
recomputes the ownership count server-side and stores the pinned input snapshot
in `finops_jb_sessions`. No record read/list endpoint exists. Email/company are
nullable and are never returned. Existing session/auth services are unchanged.

The endpoint rejects cross-site browser submissions, limits body size and
requests, and atomically reserves a request ID and record/recipient fingerprint
before using the existing SendGrid transport. Database recipient/global caps
apply across server instances. Only a canonical branded record can be sent;
there are no caller-supplied subject, HTML, destination URL or attachment fields.
Delivery tracking is disabled. SendGrid errors are not exposed or logged with
contact details. A provider failure leaves the explicitly consented save intact,
reports the failure, and does not automatically resend. Duplicate requests are
rejected to avoid ambiguous retries becoming repeated emails.

## Database setup

Use the existing database; no database is provisioned or replaced:

```sh
npx tsx scripts/setup-judgment-boundary.ts
```

This runs only additive `migrations/0014_judgment_boundary.sql`. It is idempotent,
creates the dedicated table/indexes/checks, and does not update assessment data.
The existing post-merge script also runs it after its normal schema setup.

## Verification

Unit/integration tests cover rule mappings, flags, counts, thresholds, next-move
ordering, schema/content validation, process limits, sharing/UTMs, consent,
recomputation, escaping, idempotency, caps, availability and safe email behavior.
Email transport is mocked in automated tests; real recipients must never be
contacted during QA.

The existing test suite shares a development database and changes global
publication/grounding policies. Test files run sequentially to avoid those
policies racing unrelated item/starter tests.

PDF uses Orion's Avenir and tagged-PDF accessibility helpers and draws actual
text. Two-column layout uses readable text and adds pages rather than shrinking
or clipping. Print keeps the same record and omits navigation, CTAs and capture.
Generated QA PDFs/screenshots belong under gitignored `generated-artifacts/`.

### Final verification results

#### Worksheet content release 2026-12-03.1

- The supplied worksheet landing page returned HTTP 200.
- All 64 focused content/resource tests passed, including rendered new-record
  links, safe new-tab attributes, allowed UTMs, historical shared destinations
  and Admin readiness. The signed-in Admin page was not visually inspected;
  its readiness output was verified by rendering the component in a unit test.
- `npm run check`, all 739 tests across 67 files (`npm test`), and
  `npm run build` passed. The build retained its PostCSS and bundle-size warnings.
- A preview screenshot of a synthetic record using the new release showed
  the worksheet resource alongside the other three links. No record was saved.
- All four pre-existing archived releases were compared with the prior Git
  contents and were unchanged. No production data was edited or app deployed.

#### Original module verification

- TypeScript, the existing unit/integration suite and the production build passed.
- One focused anonymous browser journey covered completion, retained answers,
  reviewed sharing, version-pinned restoration, end-only consent and a real
  save-only request. Email success/failure used a browser sink; transport behavior
  and abuse protections also have automated server tests. No real mail was sent.
- The mobile navigation overflow found during that pass was fixed and checked
  again at 375px: no elements extended beyond the viewport.
- Native keyboard Space was confirmed with Chromium after the remote test
  harness could not deliver that key. Tab, Enter and arrow navigation also passed.
- The three-process PDF was one page; the six-process PDF was two pages.
  Worst-case print fixtures with long labels and multiple flags used two readable
  pages. Print was rendered and visually inspected with dark backgrounds and focus
  outlines removed; guidance, inherited controls, next moves and footer remained.
- Automation Router and an existing assessment model route rendered unchanged.
  The single synthetic consented save was removed by its exact recorded ID.
