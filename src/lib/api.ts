import type {
  AnalysisResponse,
  AppMode,
  ChallengeResponse,
  GoalItem,
  InsightItem,
  PlanResponse,
  YearRecord,
} from '../types/records';
import { filterPublicRecords } from './privacy';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  model: string;
  geminiConfigured: boolean;
  timestamp: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  const payload = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  if (!res.ok) {
    throw new ApiError(
      payload.error || `Request failed with status ${res.status}`,
      res.status,
      payload.code
    );
  }
  return payload as T;
}

export async function getSessionMe(signal?: AbortSignal): Promise<AuthUser | null> {
  const res = await fetch('/api/auth/session', { credentials: 'same-origin', signal });
  if (!res.ok) {
    throw new ApiError(`Unable to verify session (${res.status}).`, res.status);
  }
  const payload = (await res.json()) as { authenticated: boolean; user: AuthUser | null };
  return payload.authenticated && payload.user ? payload.user : null;
}

export async function loginApi(params: { email: string; password: string }): Promise<AuthUser> {
  const payload = await postJson<{ user: AuthUser }>('/api/auth/login', params);
  return payload.user;
}

export async function registerApi(params: {
  email: string;
  password: string;
  name?: string;
}): Promise<AuthUser> {
  const payload = await postJson<{ user: AuthUser }>('/api/auth/register', params);
  return payload.user;
}

export async function logoutApi(): Promise<void> {
  await postJson<{ ok: boolean }>('/api/auth/logout', {});
}

function serializeRecord(r: YearRecord) {
  return {
    id: r.id,
    date: r.date,
    month: r.month,
    category: r.category,
    title: r.title.slice(0, 180),
    content: r.content.slice(0, 700),
    amount: r.amount,
    durationHours: r.durationHours,
    tags: r.tags.slice(0, 8),
    sourceFile: r.sourceFile.slice(0, 160),
    excluded: false as const, // Only ever called after filterPublicRecords
  };
}

export async function checkApiHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/health', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('Backend server is unreachable.');
  return (await res.json()) as HealthResponse;
}

export async function runAnalyzeApi(params: {
  mode: AppMode;
  year: number;
  statsSummary: string;
  coverageGaps: number[];
  excludedCount: number;
  allRecords: YearRecord[];
  signal?: AbortSignal;
}): Promise<AnalysisResponse> {
  const publicRecords = filterPublicRecords(params.allRecords);
  // Send up to 120 most informative non-private records (prioritizing dated & rich items)
  const sorted = [...publicRecords].sort((a, b) => {
    const scoreA = (a.date ? 2 : 0) + (a.category === 'Friction/Drains' || a.category === 'Goals/Milestones' ? 1 : 0);
    const scoreB = (b.date ? 2 : 0) + (b.category === 'Friction/Drains' || b.category === 'Goals/Milestones' ? 1 : 0);
    return scoreB - scoreA || (a.date ?? '').localeCompare(b.date ?? '');
  });

  return postJson<AnalysisResponse>(
    '/api/analyze',
    {
      mode: params.mode,
      year: params.year,
      statsSummary: params.statsSummary,
      coverageGaps: params.coverageGaps,
      excludedCount: params.excludedCount,
      records: sorted.slice(0, 120).map(serializeRecord),
    },
    params.signal
  );
}

export async function runAskApi(params: {
  mode: AppMode;
  year: number;
  question: string;
  sliceSummary: string;
  retrievedRecords: YearRecord[];
  signal?: AbortSignal;
}): Promise<{
  answer: string;
  evidenceIds: string[];
  invalidIdsStripped?: string[];
  confidence: AnalysisResponse['overallConfidence'];
  limitation: string;
  retrievedCount: number;
  model: string;
  createdAt: string;
}> {
  const publicSlice = filterPublicRecords(params.retrievedRecords).slice(0, 40);
  return postJson(
    '/api/ask',
    {
      mode: params.mode,
      year: params.year,
      question: params.question,
      sliceSummary: params.sliceSummary,
      records: publicSlice.map(serializeRecord),
    },
    params.signal
  );
}

export async function runChallengeApi(params: {
  mode: AppMode;
  year: number;
  insight: InsightItem;
  userChallenge: string;
  allRecords: YearRecord[];
  signal?: AbortSignal;
}): Promise<ChallengeResponse> {
  const publicRecords = filterPublicRecords(params.allRecords);
  // Prioritize records cited in the insight + same related months
  const citedSet = new Set(params.insight.evidenceIds);
  const monthSet = new Set(params.insight.relatedMonths ?? []);
  const prioritized = [...publicRecords].sort((a, b) => {
    const sa = (citedSet.has(a.id) ? 10 : 0) + (a.month && monthSet.has(a.month) ? 3 : 0);
    const sb = (citedSet.has(b.id) ? 10 : 0) + (b.month && monthSet.has(b.month) ? 3 : 0);
    return sb - sa;
  });

  return postJson<ChallengeResponse>(
    '/api/challenge',
    {
      mode: params.mode,
      year: params.year,
      insight: {
        id: params.insight.id,
        kind: params.insight.kind,
        title: params.insight.title,
        summary: params.insight.summary,
        evidenceIds: params.insight.evidenceIds,
        confidence: params.insight.confidence,
      },
      userChallenge: params.userChallenge,
      records: prioritized.slice(0, 60).map(serializeRecord),
    },
    params.signal
  );
}

export async function runPlanApi(params: {
  mode: AppMode;
  year: number;
  capacity: string;
  priorities: string;
  insights: InsightItem[];
  allRecords: YearRecord[];
  signal?: AbortSignal;
}): Promise<PlanResponse> {
  const validRecordIds = filterPublicRecords(params.allRecords).slice(0, 200).map((r) => r.id);
  return postJson<PlanResponse>(
    '/api/plan',
    {
      mode: params.mode,
      year: params.year,
      capacity: params.capacity,
      priorities: params.priorities,
      insights: params.insights.slice(0, 16).map((i) => ({
        id: i.id,
        kind: i.kind,
        title: i.title,
        summary: i.summary,
        evidenceIds: i.evidenceIds,
        confidence: i.confidence,
      })),
      validRecordIds,
    },
    params.signal
  );
}

export type { GoalItem };
