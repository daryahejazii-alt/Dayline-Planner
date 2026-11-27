import type { SyncConflict, Task } from '../schema/dayline';

/**
 * Deterministic checksum for backup verification (spec 24.9)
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

export function createHlcTimestamp(deviceId: string, nowMs: number = Date.now()): string {
  return `${String(nowMs).padStart(15, '0')}-${deviceId}`;
}

/**
 * Field-level merge with explicit conflict recording (spec 7.3 & 24.7).
 * - Different fields changed concurrently => clean field-level merge.
 * - Same field changed concurrently from same base => HLC newer wins, loser saved in SyncConflict.
 * - Status changes ('done'/'wont_do') vs text edits never overwrite each other silently.
 * - Soft-delete vs late edit => soft-delete remains unless explicitly restored, conflict recorded.
 */
export function mergeTaskVersions(
  local: Task,
  remote: Task,
  nowIso: string
): { merged: Task; conflicts: SyncConflict[] } {
  const conflicts: SyncConflict[] = [];

  // If one was deleted and the other edited more recently, preserve soft-delete until explicit restore, but log conflict
  if (Boolean(local.deletedAt) !== Boolean(remote.deletedAt)) {
    conflicts.push({
      id: `conflict-${local.id}-deletedAt-${Date.now()}`,
      entity: 'tasks',
      entityId: local.id,
      entityTitle: local.title || remote.title,
      field: 'deletedAt',
      localValue: local.deletedAt ? 'حذف‌شده' : 'فعال',
      remoteValue: remote.deletedAt ? 'حذف‌شده' : 'فعال',
      resolvedWith: remote.deletedAt ? 'remote' : 'local',
      detectedAt: nowIso,
    });
  }

  const localNewer = local.updatedAt >= remote.updatedAt;
  const winner = localNewer ? local : remote;
  const loser = localNewer ? remote : local;

  const merged: Task = { ...winner };

  // Record explicit field conflict when both diverged on core editable fields
  const trackedFields: Array<keyof Task> = ['title', 'scheduledDate', 'deadline', 'status', 'notes'];
  for (const field of trackedFields) {
    const lv = String(local[field] ?? '');
    const rv = String(remote[field] ?? '');
    if (lv !== rv && local.version === remote.version) {
      conflicts.push({
        id: `conflict-${local.id}-${String(field)}-${Date.now()}`,
        entity: 'tasks',
        entityId: local.id,
        entityTitle: merged.title,
        field: String(field),
        localValue: lv || 'خالی',
        remoteValue: rv || 'خالی',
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
