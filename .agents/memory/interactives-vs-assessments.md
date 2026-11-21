---
name: Interactives vs assessments
description: Why decision tools (e.g. Automation Router) live in a separate Interactives shell, and the rules new interactives must follow.
---
Interactives are a separate module from assessments: they score pieces of work, store per-user items in one generic table, and must never appear in Admin Results, benchmarks, AI summaries, or reports.

**Why:** the user decided this when scoping the Automation Router (Ignite demo 2026-11-19); more interactives are expected and must reuse the shell, not the assessment pipeline.

**How to apply:**
- A new interactive = shared registry entry + server registry entry (payload validator, optional sample sets) + client registry entry + page. No new tables unless the JSON payload truly cannot hold it.
- The server always recomputes derived results from inputs; client-sent results are discarded.
- The Router defaults to public use; administrators may intentionally restrict publication or audience per interactive. Saving and AI calls require sign-in. Signed-out work lives in localStorage and is offered for move-to-account after sign-in.
- AI features use the admin-configured provider chain (Foundry), never the Replit OpenAI integration; AI-suggested values must be confirmed one by one before they count.
- Stage/presentation views use explicit high-contrast colours, not theme tokens, and live "what if" edits on stage are never saved.

Keep the route and explanation public, then invite users to "Get started building." Any signed-in user may generate a personalized starter; only Orion administrators may upload and activate grounding guides.

**Why:** the user chose an account-based starter benefit after routing, rather than gating the route or limiting starters to paid users.

**How to apply:** preserve the request through sign-in, keep next-step generation separate from score suggestions, and scope the guide to this interactive rather than assessment or company-wide grounding.

Use one shared Router grounding guide, not a new file for every end-user domain.

**Why:** the user explicitly rejected a file-per-domain approach.

**How to apply:** personalize starters from the user's request using the shared guide; do not make separate domain or client guardrail uploads a prerequisite for getting a starter.

Unknown service addresses should remain user-fillable placeholders, not model-invented example URLs or a reason to require another grounding upload.

**Why:** production starter generation was rejected by URL grounding even though the underlying route and request remained valid; a generic safety failure can obscure this distinction.

**How to apply:** preserve link provenance checks, distinguish complete references from sentence/Markdown punctuation, and give the model specific validation correction instructions on retry rather than repeating an identical request.

Module-specific grounding must not dominate the shared Knowledge Base or push its main articles below module controls.

**Why:** the user objected to the Router's grounding form taking priority over the main Knowledge Base.

**How to apply:** keep module grounding within its own administration, collapsed until requested; preserve the shared Knowledge Base for its main documents.

Starter job idempotency and shared AI usage authorization are separate responsibilities. Reconnecting must not spend another usage authorization; interrupted generation requires an explicit retry.

**Why:** usage limits are being developed separately across Router AI operations. Adding quotas or provider leases to job recovery would create competing limits and could charge refreshes as new generations.

**How to apply:** integrate shared usage authorization only at the winning new/retry job attempt. Keep reconnect/status reads and duplicate submissions outside that gate.

Build starters belong in a wide, closeable and reopenable modal, not as a long document in the result sidebar.

**Why:** the user found the generated output too narrow and oddly formatted, and wanted a roughly 30-second expectation plus clickable links.

**How to apply:** keep the sidebar concise, render readable Markdown with safe clickable links, and make opening or closing the modal independent of generation. Show timing as an estimate, not a guarantee; reopening must not generate again.

The requested dual-screen scope is a draggable presentation pop-out, not a synchronized laptop presenter console.

**Why:** the user clarified that it "just need[s] to popout a screen that can be dragged onto second monitor."

**How to apply:** keep the main Router open and control the presentation in its own window; do not expand this into cross-window remote controls without a new request.

Global-admin previews bypass interactive publication and audience restrictions, not ownership of another user's saved work. Disabling an interactive must not delete saved requests.

**Why:** administrators need to review a tool without reopening it to its audience, and temporary availability changes must be reversible without user data loss.

**How to apply:** distinguish admin preview from normal availability, preserve per-user data boundaries, and enforce audience restrictions on direct APIs as well as catalog listings.

Social-sharing previews promote the public interactive, never a user's saved request or generated starter.

**Why:** LinkedIn and other external crawlers fetch previews without the user's authenticated session; private work must not become preview content.

**How to apply:** keep metadata tool-specific and independent of account state or request parameters, and deliver it in the initial HTML rather than depending on client-side JavaScript.

Public catalog and interactive introductions must also be readable without JavaScript; sharing
metadata alone does not make the tool understandable to web readers.

**Why:** an external reader could fetch the Router but received no body text, and
the Interactives index exposed only the generic assessment description.

**How to apply:** serve honest public overviews using the actual tool vocabulary
and rules, with anonymous catalog availability checks. Apply the same principle
to published public assessment, course and academy descriptions, not their
questions, lesson content or learner records. Keep saved work and shared answer
payloads out of the initial HTML. Do not make private items public merely to
improve crawlability.

Keep stored routing output language-independent (canonical English) and localize explanations from the original inputs when displaying them. Never translate user-authored request text; only untouched built-in examples may be localized.

**Why:** users can switch languages after saving, including for requests saved before localization existed. Changing language must not rewrite their saved work or restart a saved revisit period.

**How to apply:** use localized templates for every display surface, including CSV exports and printable cards, while keeping server recomputation authoritative and preserving the existing revisit date when its rule still applies.
