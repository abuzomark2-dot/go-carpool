# Pre-launch load test (isolated QA only)

Do not load-test the live GO Carpool project. No production data, credentials, payments, external routing traffic, or real GPS points. The QA branch does not change runtime code.

## Verified offline on 2026-12-01
- Existing booking-smoke suite: 144/144 passed against current beta.html.
- Polling model: 25, 50, 100, 200 simulated user counts produce 29.3, 57.3, 114.6, 229.2 modeled API requests/sec respectively. This is an illustrative workload, not measured throughput.
- Local runner guard and endpoint generation: three offline checks passed. HTTP load runner itself not yet executed.

## Run
1. Provision an isolated local Supabase instance with a reviewed schema-only export and synthetic data. Never proxy its local port to production. The repository currently lacks complete backend migrations, so schema restore and fixture provisioning are prerequisites.
2. Prepare a JSON array outside the repository containing 200 distinct synthetic authenticated user sessions. Each object has userId, token, mode (driver/passenger/tracking); driver requires tripId and bookingId, tracking requires bookingId belonging to that participant. Seed matching test rows. Use only the local instance publishable/anon key, not a service-role key.
3. Run `node tests/booking-smoke.cjs` and `node tests/polling-load-model.cjs`.
4. Set GO_TEST_ISOLATED=yes, GO_TEST_KEY (local key), GO_TEST_FIXTURES (external fixture file). Run `node tests/load-local.cjs 25`, then 50, 100, 200 individually, advancing only after reviewing previous results. The runner uses a fixed loopback origin, refuses redirects, tests for 60 seconds, and stops scheduling when errors reach 25.
5. Initial QA gates: <=1% request errors and p95 <=1000 ms for this read workload; verify all expected business response fields independently, inspect CPU, memory, connections, slow queries, I/O and egress. Repeat with longer soak and production-equivalent compute before any capacity claim. Local latency cannot establish hosted Free-tier capacity.

## Still required
- Isolated concurrent write scenarios: last seat contention, duplicate booking, mutual fare agreement, idempotency, driver fee restriction, chat writes, GPS lease updates, unauthorized cross-account access. Use synthetic fixtures and no external payment or routing service. Verify database invariants after each run.
- Real-device responsiveness and reconnect burst testing.
- Compare hosted staging capacity to production budget; owner approval required for paid infrastructure.
- Reduce query fan-out with consolidated read APIs and validated caching; do not weaken RLS or delay critical trip changes.
