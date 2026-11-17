---
name: Judgment Boundary privacy contract
description: Why this interactive is an exception to signed-in item persistence and must isolate share data from trackers.
---
The Judgment Boundary Builder is a deterministic public decision tool. Completion
and viewing results remain public; saving and sharing require sign-in. Export and
print actions are also signed-in actions. Use is subject to Synozur's Terms and
Conditions, and submitted emails may be used for marketing with clear disclosure.

**Why:** The user explicitly changed the policy to "you only get to save and share
results if youre logged in" and "of course we will use emails for marketing."

**How to apply:** Keep anonymous answers and contact drafts in memory. Enforce
authenticated saving and share generation server-side and disclose marketing use
before submission; do not promise marketing exclusion. Shared links contain only reviewed non-contact
inputs, pinned content/rule identity and frozen date. Treat URL encoding as public,
not encryption. Keep share URLs/raw answers out of automatic tracker payloads as
well as explicit events; setting a data property named `url` does not sanitize an
analytics tracker's own captured URL.
