import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { and, desc, eq, gte } from 'drizzle-orm';
import { db, isPostgresConfigured } from './index.ts';
import { heatmapSnapshots, users } from './schema.ts';
import type { HeatmapMatrix, HeatmapParams, HeatmapSnapshotRecord, TakeawaysBundle } from '../lib/types.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const LOCAL_FILE = path.resolve(DATA_DIR, 'snapshots.json');

interface LocalStoreShape {
  snapshots: Array<HeatmapSnapshotRecord & { ownerUid?: string }>;
}

function readLocalStore(): LocalStoreShape {
  try {
    if (!fs.existsSync(LOCAL_FILE)) {
      return { snapshots: [] };
    }
    const raw = fs.readFileSync(LOCAL_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as LocalStoreShape;
    return Array.isArray(parsed.snapshots) ? parsed : { snapshots: [] };
  } catch {
    return { snapshots: [] };
  }
}

function writeLocalStore(data: LocalStoreShape): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LOCAL_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist local snapshot cache:', err);
  }
}

function mapDbRowToSnapshot(row: typeof heatmapSnapshots.$inferSelect): HeatmapSnapshotRecord {
  return {
    id: row.id,
    slug: row.slug,
    querySignature: row.querySignature,
    params: JSON.parse(row.paramsJson) as HeatmapParams,
    matrix: JSON.parse(row.matrixJson) as HeatmapMatrix,
    takeaways: JSON.parse(row.takeawaysJson) as TakeawaysBundle,
    sourceMode: row.sourceMode,
    sampleSize: row.sampleSize,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
  };
}

export async function getOrCreateUser(uid: string, email: string) {
  if (!isPostgresConfigured()) {
    return { id: 0, uid, email };
  }
  try {
    const result = await db
      .insert(users)
      .values({ uid, email })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function findCachedSnapshotBySignature(
  querySignature: string,
  ttlMs: number,
): Promise<HeatmapSnapshotRecord | null> {
  const cutoff = new Date(Date.now() - ttlMs);

  if (!isPostgresConfigured()) {
    const local = readLocalStore();
    const match = local.snapshots.find(
      (s) => s.querySignature === querySignature && new Date(s.createdAt).getTime() >= cutoff.getTime(),
    );
    return match ? { ...match, cached: true } : null;
  }

  try {
    const rows = await db
      .select()
      .from(heatmapSnapshots)
      .where(
        and(
          eq(heatmapSnapshots.querySignature, querySignature),
          gte(heatmapSnapshots.createdAt, cutoff),
        ),
      )
      .orderBy(desc(heatmapSnapshots.createdAt))
      .limit(1);

    if (rows.length === 0) return null;
    return { ...mapDbRowToSnapshot(rows[0]), cached: true };
  } catch (error) {
    console.error('Database cache lookup failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function saveSnapshot(input: {
  slug: string;
  querySignature: string;
  params: HeatmapParams;
  matrix: HeatmapMatrix;
  takeaways: TakeawaysBundle;
  sourceMode: string;
  sampleSize: number;
  userId?: number | null;
  ownerUid?: string;
}): Promise<HeatmapSnapshotRecord> {
  const id = `hm_${crypto.randomBytes(8).toString('hex')}`;
  const createdAt = new Date().toISOString();

  if (!isPostgresConfigured()) {
    const store = readLocalStore();
    const record: HeatmapSnapshotRecord & { ownerUid?: string } = {
      id,
      slug: input.slug,
      querySignature: input.querySignature,
      params: input.params,
      matrix: input.matrix,
      takeaways: input.takeaways,
      sourceMode: input.sourceMode,
      sampleSize: input.sampleSize,
      createdAt,
      ownerUid: input.ownerUid,
    };
    store.snapshots = [record, ...store.snapshots.slice(0, 79)];
    writeLocalStore(store);
    return record;
  }

  try {
    const inserted = await db
      .insert(heatmapSnapshots)
      .values({
        id,
        slug: input.slug,
        userId: input.userId ?? null,
        querySignature: input.querySignature,
        paramsJson: JSON.stringify(input.params),
        matrixJson: JSON.stringify(input.matrix),
        takeawaysJson: JSON.stringify(input.takeaways),
        sourceMode: input.sourceMode,
        sampleSize: input.sampleSize,
      })
      .returning();

    return mapDbRowToSnapshot(inserted[0]);
  } catch (error) {
    console.error('Database snapshot insert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getSnapshotBySlugOrId(slugOrId: string): Promise<HeatmapSnapshotRecord | null> {
  if (!isPostgresConfigured()) {
    const store = readLocalStore();
    const found = store.snapshots.find((s) => s.slug === slugOrId || s.id === slugOrId);
    return found ?? null;
  }

  try {
    const bySlug = await db
      .select()
      .from(heatmapSnapshots)
      .where(eq(heatmapSnapshots.slug, slugOrId))
      .limit(1);
    if (bySlug.length > 0) return mapDbRowToSnapshot(bySlug[0]);

    const byId = await db
      .select()
      .from(heatmapSnapshots)
      .where(eq(heatmapSnapshots.id, slugOrId))
      .limit(1);
    if (byId.length > 0) return mapDbRowToSnapshot(byId[0]);

    return null;
  } catch (error) {
    console.error('Database snapshot lookup failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listRecentSnapshots(limit = 12): Promise<HeatmapSnapshotRecord[]> {
  if (!isPostgresConfigured()) {
    const store = readLocalStore();
    return store.snapshots.slice(0, limit);
  }

  try {
    const rows = await db
      .select()
      .from(heatmapSnapshots)
      .orderBy(desc(heatmapSnapshots.createdAt))
      .limit(limit);
    return rows.map(mapDbRowToSnapshot);
  } catch (error) {
    console.error('Database list snapshots failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listUserSnapshots(uid: string, limit = 20): Promise<HeatmapSnapshotRecord[]> {
  if (!isPostgresConfigured()) {
    const store = readLocalStore();
    return store.snapshots.filter((s) => s.ownerUid === uid).slice(0, limit);
  }

  try {
    const rows = await db
      .select({ snapshot: heatmapSnapshots })
      .from(heatmapSnapshots)
      .innerJoin(users, eq(heatmapSnapshots.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(heatmapSnapshots.createdAt))
      .limit(limit);

    return rows.map((r) => mapDbRowToSnapshot(r.snapshot));
  } catch (error) {
    console.error('Database list user snapshots failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteUserSnapshot(uid: string, snapshotId: string): Promise<boolean> {
  if (!isPostgresConfigured()) {
    const store = readLocalStore();
    const before = store.snapshots.length;
    store.snapshots = store.snapshots.filter((s) => !(s.id === snapshotId && s.ownerUid === uid));
    if (store.snapshots.length !== before) {
      writeLocalStore(store);
      return true;
    }
    return false;
  }

  try {
    const userRow = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (userRow.length === 0) return false;
    const deleted = await db
      .delete(heatmapSnapshots)
      .where(and(eq(heatmapSnapshots.id, snapshotId), eq(heatmapSnapshots.userId, userRow[0].id)))
      .returning({ id: heatmapSnapshots.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database delete snapshot failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
