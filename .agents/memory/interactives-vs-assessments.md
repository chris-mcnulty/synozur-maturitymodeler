---
name: Interactives vs assessments
description: Why decision tools (e.g. Automation Router) live in a separate Interactives shell, and the rules new interactives must follow.
---
Interactives are a separate module from assessments: they score pieces of work, store per-user items in one generic table, and must never appear in Admin Results, benchmarks, AI summaries, or reports.

**Why:** the user decided this when scoping the Automation Router (Ignite demo 2026-11-19); more interactives are expected and must reuse the shell, not the assessment pipeline.

**How to apply:**
- A new interactive = shared registry entry + server registry entry (payload validator, optional sample sets) + client registry entry + page. No new tables unless the JSON payload truly cannot hold it.
- The server always recomputes derived results from inputs; client-sent results are discarded.
- Public use without sign-in is a requirement; saving and AI calls require sign-in. Signed-out work lives in localStorage and is offered for move-to-account after sign-in.
- AI features use the admin-configured provider chain (Foundry), never the Replit OpenAI integration; AI-suggested values must be confirmed one by one before they count.
- Stage/presentation views use explicit high-contrast colours, not theme tokens, and live "what if" edits on stage are never saved.

Keep stored routing output language-independent (canonical English) and localize explanations from the original inputs when displaying them. Never translate user-authored request text; only untouched built-in examples may be localized.

**Why:** users can switch languages after saving, including for requests saved before localization existed. Changing language must not rewrite their saved work or restart a saved revisit period.

**How to apply:** use localized templates for every display surface, including CSV exports and printable cards, while keeping server recomputation authoritative and preserving the existing revisit date when its rule still applies.
