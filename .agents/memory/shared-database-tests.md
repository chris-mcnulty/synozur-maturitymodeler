---
name: Shared database test isolation
description: Why integration test files cannot concurrently change global interactive policies.
---
Tests that change global interactive publication or grounding policies must not
run concurrently with tests expecting those policies to be available.

**Why:** Independent suite runs produced intermittent forbidden responses and
stale-state failures even when each suite passed alone: the suites shared the
same database and changed the same global settings.

**How to apply:** Preserve sequential file execution unless tests are moved to
properly isolated databases or replace only their own policy dependencies with
explicit scoped fixtures. Adding more retries does not fix the underlying race.
