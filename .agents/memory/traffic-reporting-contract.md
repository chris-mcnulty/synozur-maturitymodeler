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

The user states that Synozur central treats Orion visits as marketing sessions.
Preserve that consumer's existing traffic contract while disclosing that retained
page-view rows do not establish real session boundaries.

**Why:** Central requires authoritative totals and breakdowns for the same window,
explicit coverage/timezone/filter rules, and replacement snapshots. It must not
double-count repeated pulls or invent unavailable historical metrics.

**How to apply:** Keep activity separate. Recorded pageviews can reuse the same
observations, never add to visits. Mark visitors/session duration unavailable
unless actually measured; daily IP hashes are not unique people. Preserve unknown
historical activation dates as unknown.
