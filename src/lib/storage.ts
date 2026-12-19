import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AnalysisResponse,
  AppMode,
  AskMessage,
  GoalItem,
  SourceFileMeta,
  YearRecord,
} from '../types/records';

export interface WorkspaceSnapshot {
  mode: AppMode;
  records: YearRecord[];
  files: SourceFileMeta[];
  analysis: AnalysisResponse | null;
  askHistory: AskMessage[];
  goals: GoalItem[];
  updatedAt: string;
}

interface DarpanDB extends DBSchema {
  workspace: {
    key: string;
    value: WorkspaceSnapshot;
  };
}

const DB_NAME = 'darpan-ai-db';
const DB_VERSION = 1;

/**
 * Returns a strict per-user IndexedDB storage key so switching accounts
 * never leaks one user's records, analyses, or goals into another session.
 */
export function getWorkspaceKey(userId: string): string {
  const safeId = userId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) {
    throw new Error('A valid authenticated user ID is required to access workspace storage.');
  }
  return `workspace:${safeId}`;
}

let dbPromise: Promise<IDBPDatabase<DarpanDB>> | null = null;

function getDb(): Promise<IDBPDatabase<DarpanDB>> {
  if (!dbPromise) {
    dbPromise = openDB<DarpanDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('workspace')) {
          db.createObjectStore('workspace');
        }
      },
    });
  }
  return dbPromise;
}

export async function loadWorkspace(userId: string): Promise<WorkspaceSnapshot | null> {
  try {
    const db = await getDb();
    return (await db.get('workspace', getWorkspaceKey(userId))) ?? null;
  } catch {
    return null;
  }
}

export async function saveWorkspace(userId: string, snapshot: WorkspaceSnapshot): Promise<void> {
  try {
    const db = await getDb();
    await db.put(
      'workspace',
      { ...snapshot, updatedAt: new Date().toISOString() },
      getWorkspaceKey(userId)
    );
  } catch {
    // Graceful no-op if storage quota is blocked in private browsing
  }
}

export async function clearWorkspace(userId: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete('workspace', getWorkspaceKey(userId));
  } catch {
    // Ignore
  }
}
