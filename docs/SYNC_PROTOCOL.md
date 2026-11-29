# Dayline 2.0 — Sync Protocol Specification

## 1. Hybrid Logical Clock (HLC)

Implemented in `/src/core/syncEngine.ts`:
- Format: `<15-digit zero-padded wall_ms>-<6-digit counter>-<deviceId>`
- `tickHlcClock(state, nowMs)` enforces strict monotonicity even if the system wall clock jumps backward.
- `recvHlcClock(state, remoteHlc, nowMs)` advances local logical time monotonically past received server/peer timestamps.

## 2. Outbox & Mutation Lifecycle

All 16 entity collections + 2 singleton documents enqueue `OutboxMutation` records locally in the user-scoped IndexedDB namespace (`workspace-guest` or `workspace-user-<id>`):
- **Collections:** `tasks`, `subtasks`, `plans`, `projects`, `tags`, `habits`, `habitLogs`, `recurrenceSeries`, `recurrenceExceptions`, `focusSessions`, `reflections`, `seasonGoals`, `moneyEntries`, `aiDrafts`
- **Singletons:** `moneySettings`, `preferences`

## 3. Single-Writer Push (`POST /api/sync/push`)

1. Client sends batched mutations (`mutations[]`).
2. Worker routes authenticated request to `UserHubDO` (or local async user lock in Node dev), ensuring serialized per-user writes.
3. Each mutation is checked against `processed_mutations` for idempotency (`clientMutationId`).
4. Payloads are validated by Zod (`SyncEntitySchema` in `worker/db/repository.ts`). Invalid payloads are recorded in `rejected[]` and **never acknowledged** (`ackedIds` excludes them).
5. Valid concurrent edits with matching or stale versions trigger field-level comparison (`mergeTaskVersions` / `mergeEntityRecord`):
   - Non-conflicting fields merge cleanly.
   - True same-field collisions preserve the winning baseline in `record_history` and emit a `sync_conflicts` entry for explicit user resolution (`keep_local`, `keep_remote`, `keep_both`).
6. Successful mutations increment monotonic `change_log.seq`, store entity JSON, and return `ackedIds`, `rejected`, `conflicts`, and `serverSeq`.

## 4. Incremental Pull, Snapshot Recovery & Live WebSocket Wakeup

- **Pull (`GET /api/sync/pull?since=<seq>`):** Returns ordered `changes[]` (`payloadJson`, `op`, `version`, `hlc`, `entity`, `entityId`), open `conflicts[]`, `latestSeq`, and `cursorExpired`.
- **Snapshot Bootstrap (`GET /api/sync/snapshot`):** Triggered automatically on initial account sign-in (`lastServerSeq === 0`) or whenever `cursorExpired === true` (e.g. old compacted history).
- **WebSocket (`GET /api/sync/ws`):** Upgrades via `UserHubDO` (`acceptWebSocket`); pushes `{ type: 'sync_available', seq }` to peer devices immediately after another device commits a mutation.
