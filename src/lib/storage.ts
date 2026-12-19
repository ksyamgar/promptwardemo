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
const STORE_KEY = 'active-workspace';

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

export async function loadWorkspace(): Promise<WorkspaceSnapshot | null> {
  try {
    const db = await getDb();
    return (await db.get('workspace', STORE_KEY)) ?? null;
  } catch {
    return null;
  }
}

export async function saveWorkspace(snapshot: WorkspaceSnapshot): Promise<void> {
  try {
    const db = await getDb();
    await db.put('workspace', { ...snapshot, updatedAt: new Date().toISOString() }, STORE_KEY);
  } catch {
    // Graceful no-op if storage quota is blocked in private browsing
  }
}

export async function clearWorkspace(): Promise<void> {
  try {
    const db = await getDb();
    await db.delete('workspace', STORE_KEY);
  } catch {
    // Ignore
  }
}
