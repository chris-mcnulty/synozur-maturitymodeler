---
name: First-party traffic and usage reporting
description: Why central reporting and Orion use shared aggregates, and why reconstructed activity is not a historical audit.
---
Keep Orion's reporting based on its existing first-party data and the Galaxy
central-reporting feed rather than introducing a parallel analytics provider.

**Why:** Synozur uses a central web reporting system. The previous dashboard only
collected home/authentication visits, so its totals understated use of the rest
of the product. A separate provider would not repair the central feed.

**How to apply:** Preserve existing central consumers when expanding the
reporting contract. Explain that the central app pulls data and may need its own
display changes; Orion-side changes do not prove that consumer was updated.

Distinguish browser observations from outcomes reconstructed from currently
retained records. Neither is a unique-person count or an immutable event ledger.

**Why:** Reconstructing retained outcomes provides useful historical counts
without inventing missing page visits, but deletions can reduce those counts.

**How to apply:** Keep source and limitations visible. Do not present combined
action totals as conversions. Shared decision URLs and free-form answers must
never enter page or event payloads.
