import type { SyncConflict, Task } from '../schema/dayline';

/**
 * Synchronous deterministic FNV-1a checksum (kept for backward-compatible backup files).
 */
export function computeDataChecksum(input: unknown): string {
  const str = JSON.stringify(input);
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Cryptographic SHA-256 checksum via WebCrypto (works in Browser, Workers, and Node >= 20).
 */
export async function computeSha256Checksum(input: unknown): Promise<string> {
  const str = typeof input === 'string' ? input : JSON.stringify(input);
  const bytes = new TextEncoder().encode(str);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `sha256-${hex}`;
}

export async function verifyDataChecksum(input: unknown, expectedChecksum: string): Promise<boolean> {
  if (!expectedChecksum) return false;
  if (expectedChecksum.startsWith('sha256-')) {
    return (await computeSha256Checksum(input)) === expectedChecksum;
  }
  if (expectedChecksum.startsWith('fnv1a-')) {
    return computeDataChecksum(input) === expectedChecksum;
  }
  return false;
}

// ---------- Monotonic Hybrid Logical Clock (HLC) ----------

export interface HlcState {
  lastMs: number;
  counter: number;
  deviceId: string;
}

export function createHlcState(deviceId: string, nowMs: number = Date.now()): HlcState {
  return { lastMs: Math.max(0, Math.floor(nowMs)), counter: 0, deviceId };
}

export function formatHlc(ms: number, counter: number, deviceId: string): string {
  return `${String(Math.max(0, Math.floor(ms))).padStart(15, '0')}:${String(Math.max(0, Math.floor(counter))).padStart(4, '0')}-${deviceId}`;
}

export function createHlcTimestamp(deviceId: string, nowMs: number = Date.now(), counter = 0): string {
  return formatHlc(nowMs, counter, deviceId);
}

export function parseHlcTimestamp(hlc: string): { ms: number; counter: number; deviceId: string } {
  if (!hlc) return { ms: 0, counter: 0, deviceId: '' };
  const dashIdx = hlc.indexOf('-');
  const head = dashIdx >= 0 ? hlc.slice(0, dashIdx) : hlc;
  const deviceId = dashIdx >= 0 ? hlc.slice(dashIdx + 1) : '';
  const colonIdx = head.indexOf(':');
  if (colonIdx >= 0) {
    const ms = Number(head.slice(0, colonIdx)) || 0;
    const counter = Number(head.slice(colonIdx + 1)) || 0;
    return { ms, counter, deviceId };
  }
  return { ms: Number(head) || 0, counter: 0, deviceId };
}

export function compareHlc(a: string, b: string): number {
  const pa = parseHlcTimestamp(a);
  const pb = parseHlcTimestamp(b);
  if (pa.ms !== pb.ms) return pa.ms - pb.ms;
  if (pa.counter !== pb.counter) return pa.counter - pb.counter;
  return pa.deviceId.localeCompare(pb.deviceId);
}

export function tickHlcClock(state: HlcState, nowMs: number = Date.now()): { nextState: HlcState; hlc: string } {
  const wallMs = Math.max(0, Math.floor(nowMs));
  if (wallMs > state.lastMs) {
    const nextState: HlcState = { lastMs: wallMs, counter: 0, deviceId: state.deviceId };
    return { nextState, hlc: formatHlc(nextState.lastMs, nextState.counter, nextState.deviceId) };
  }
  const nextState: HlcState = {
    lastMs: state.lastMs,
    counter: state.counter + 1,
    deviceId: state.deviceId,
  };
  return { nextState, hlc: formatHlc(nextState.lastMs, nextState.counter, nextState.deviceId) };
}

export function recvHlcClock(
  state: HlcState,
  remoteHlc: string,
  nowMs: number = Date.now()
): { nextState: HlcState; hlc: string } {
  const wallMs = Math.max(0, Math.floor(nowMs));
  const remote = parseHlcTimestamp(remoteHlc);
  const maxMs = Math.max(wallMs, state.lastMs, remote.ms);

  let nextCounter = 0;
  if (maxMs === state.lastMs && maxMs === remote.ms) {
    nextCounter = Math.max(state.counter, remote.counter) + 1;
  } else if (maxMs === state.lastMs) {
    nextCounter = state.counter + 1;
  } else if (maxMs === remote.ms) {
    nextCounter = remote.counter + 1;
  }

  const nextState: HlcState = {
    lastMs: maxMs,
    counter: nextCounter,
    deviceId: state.deviceId,
  };
  return { nextState, hlc: formatHlc(nextState.lastMs, nextState.counter, nextState.deviceId) };
}

// ---------- Field-Level Conflict-Aware Merging ----------

function isLocalNewer(
  localUpdatedAt: string,
  remoteUpdatedAt: string,
  localHlc?: string,
  remoteHlc?: string
): boolean {
  if (localHlc && remoteHlc) {
    const cmp = compareHlc(localHlc, remoteHlc);
    if (cmp !== 0) return cmp > 0;
  }
  return localUpdatedAt >= remoteUpdatedAt;
}

/**
 * Field-level merge with explicit conflict recording (spec 7.3 & 24.7).
 * - Uses neutral semantic tokens ('Deleted' / 'Active' / 'Empty') for storage/API parity.
 * - Status changes ('done'/'wont_do') vs text edits never overwrite each other silently.
 * - Soft-delete vs late edit => soft-delete remains unless explicitly restored, conflict recorded.
 */
export function mergeTaskVersions(
  local: Task,
  remote: Task,
  nowIso: string,
  localHlc?: string,
  remoteHlc?: string
): { merged: Task; conflicts: SyncConflict[] } {
  const conflicts: SyncConflict[] = [];
  const localNewer = isLocalNewer(local.updatedAt, remote.updatedAt, localHlc, remoteHlc);

  if (Boolean(local.deletedAt) !== Boolean(remote.deletedAt)) {
    conflicts.push({
      id: `conflict-${local.id}-deletedAt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      entity: 'tasks',
      entityId: local.id,
      entityTitle: local.title || remote.title,
      field: 'deletedAt',
      localValue: local.deletedAt ? 'Deleted' : 'Active',
      remoteValue: remote.deletedAt ? 'Deleted' : 'Active',
      resolvedWith: remote.deletedAt ? 'remote' : 'local',
      detectedAt: nowIso,
    });
  }

  const winner = localNewer ? local : remote;
  const loser = localNewer ? remote : local;

  const merged: Task = { ...winner };

  const trackedFields: Array<keyof Task> = ['title', 'scheduledDate', 'deadline', 'status', 'notes', 'startTime', 'endTime'];
  for (const field of trackedFields) {
    const lv = String(local[field] ?? '');
    const rv = String(remote[field] ?? '');
    if (lv !== rv) {
      conflicts.push({
        id: `conflict-${local.id}-${String(field)}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        entity: 'tasks',
        entityId: local.id,
        entityTitle: merged.title,
        field: String(field),
        localValue: lv || 'Empty',
        remoteValue: rv || 'Empty',
        resolvedWith: localNewer ? 'local' : 'remote',
        detectedAt: nowIso,
      });
    }
  }

  // Never let a text edit erase a 'done' or 'wont_do' status from the other device if status was pending on winner
  if (winner.status === 'pending' && (loser.status === 'done' || loser.status === 'wont_do')) {
    merged.status = loser.status;
  }

  // Soft delete wins unless explicitly restored
  if (local.deletedAt || remote.deletedAt) {
    merged.deletedAt = remote.deletedAt || local.deletedAt;
  }

  merged.version = Math.max(local.version, remote.version) + 1;
  merged.updatedAt = nowIso;

  return { merged, conflicts };
}

/**
 * Generic field-level merge for all other versioned entities (plans, projects, habits, moneyEntries, etc.).
 */
export function mergeEntityRecord<
  T extends { id: string; version: number; updatedAt: string; deletedAt?: string | null; title?: string; name?: string }
>(
  entity: string,
  local: T,
  remote: T,
  nowIso: string,
  trackedFields: Array<keyof T>,
  localHlc?: string,
  remoteHlc?: string
): { merged: T; conflicts: SyncConflict[] } {
  const conflicts: SyncConflict[] = [];
  const localNewer = isLocalNewer(local.updatedAt, remote.updatedAt, localHlc, remoteHlc);
  const winner = localNewer ? local : remote;
  const merged: T = { ...winner };
  const entityTitle = String(merged.title ?? merged.name ?? merged.id);

  if (Boolean(local.deletedAt) !== Boolean(remote.deletedAt)) {
    conflicts.push({
      id: `conflict-${entity}-${local.id}-deletedAt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      entity,
      entityId: local.id,
      entityTitle,
      field: 'deletedAt',
      localValue: local.deletedAt ? 'Deleted' : 'Active',
      remoteValue: remote.deletedAt ? 'Deleted' : 'Active',
      resolvedWith: remote.deletedAt ? 'remote' : 'local',
      detectedAt: nowIso,
    });
  }

  for (const field of trackedFields) {
    const lv = String(local[field] ?? '');
    const rv = String(remote[field] ?? '');
    if (lv !== rv) {
      conflicts.push({
        id: `conflict-${entity}-${local.id}-${String(field)}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        entity,
        entityId: local.id,
        entityTitle,
        field: String(field),
        localValue: lv || 'Empty',
        remoteValue: rv || 'Empty',
        resolvedWith: localNewer ? 'local' : 'remote',
        detectedAt: nowIso,
      });
    }
  }

  if (local.deletedAt || remote.deletedAt) {
    merged.deletedAt = remote.deletedAt || local.deletedAt;
  }

  merged.version = Math.max(local.version, remote.version) + 1;
  merged.updatedAt = nowIso;

  return { merged, conflicts };
}
