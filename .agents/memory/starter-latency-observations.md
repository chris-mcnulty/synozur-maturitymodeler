---
name: Starter latency observations
description: Keep observed starter performance separate from test simulations.
---
Latency history intended for admins must contain real provider observations,
not mocked-provider test results. Intercept usage writes in tests that simulate
Foundry; do not let their near-zero durations enter the operational history.

**Why:** a mocked generation is indistinguishable from an extremely fast real
request once reduced to timing aggregates, making the reported performance
misleading.

**How to apply:** use synthetic fixtures for repeatable correctness tests and
separate real Foundry probes for performance observations. Report sample counts
and measurement boundaries, and do not claim total speedups when provider-time
variation outweighs a local preparation improvement.

Best-effort telemetry must not block the response it measures. Report service
work separately from HTTP completion, and start the logging write after response
finish for HTTP callers.

**Why:** awaiting telemetry can erase small cache-hit improvements while leaving
the added delay invisible in a service-only timer.

**How to apply:** test with a deliberately stalled usage-log writer and confirm
new, cached and failed responses still complete.

For resumable background generation, HTTP 202 is job acceptance, not generated
output. Keep acceptance timing separate from worker service phases; cached
responses may have their own HTTP completion timing.

**Why:** comparing a fast queue acknowledgement with a complete Foundry run
would falsely imply that generation became faster.

**How to apply:** do not put acceptance duration into a background generation's
total or present an unmeasured generation HTTP duration as zero.
