---
name: Judgment Boundary privacy contract
description: Why this interactive is an exception to signed-in item persistence and must isolate share data from trackers.
---
The Judgment Boundary Builder is a deterministic public decision tool. Completion,
printing, downloading and sharing never require an account or email. Its dedicated
anonymous session capture is an explicit exception to generic signed-in interactive
item persistence.

**Why:** The user required no application-persisted personal data before the
optional end form is explicitly submitted with save/email consent.

**How to apply:** Keep answers and contact drafts in memory; do not reuse the
Router's local-storage/account migration flow. Do not add marketing subscriptions
or generic item-save support. Shared links contain only reviewed non-contact
inputs, pinned content/rule identity and frozen date. Treat URL encoding as public,
not encryption. Keep share URLs/raw answers out of automatic tracker payloads as
well as explicit events; setting a data property named `url` does not sanitize an
analytics tracker's own captured URL.
