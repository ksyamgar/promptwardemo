export type AppMode = 'personal' | 'team';

export type AppTab = 'upload' | 'log' | 'dashboard' | 'ask' | 'plan' | 'story';

export type RecordCategory =
  | 'Projects/Work'
  | 'Health/Energy'
  | 'Finance/Expense'
  | 'Journal/Reflection'
  | 'Goals/Milestones'
  | 'Friction/Drains';

export type SourceFormat = 'csv' | 'ics' | 'txt' | 'md' | 'json' | 'pdf' | 'paste' | 'daily';

export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'insufficient';

export type InsightKind =
  | 'highlight'
  | 'pattern'
  | 'turning_point'
  | 'blind_spot'
  | 'limitation';

export type ChallengeVerdict = 'revised' | 'nuanced' | 'maintained';

export type MitraMood =
  | 'curious'
  | 'thinking'
  | 'celebrating'
  | 'honest_alert'
  | 'planning'
  | 'privacy_shield';

export interface YearRecord {
  id: string;
  date: string | null; // ISO YYYY-MM-DD when valid
  month: number | null; // 1..12
  year: number | null;
  category: RecordCategory;
  title: string;
  content: string;
  amount: number | null;
  durationHours: number | null;
  tags: string[];
  sourceFile: string;
  sourceFormat: SourceFormat;
  excluded: boolean;
  rawSnippet: string;
  isDuplicate?: boolean;
  missingDate?: boolean;
}

export interface SourceFileMeta {
  name: string;
  format: SourceFormat;
  sizeBytes: number;
  rowCount: number;
  validDateCount: number;
  missingDateCount: number;
  duplicateCount: number;
  excluded: boolean;
  uploadedAt: string;
  detectedColumns?: string[];
  columnMapping?: Record<string, string>;
  isSample?: boolean;
}

export interface DataQualityReport {
  totalRecords: number;
  nonPrivateRecords: number;
  privateRecords: number;
  validDates: number;
  missingDates: number;
  duplicates: number;
  monthsCovered: number[];
  coverageGaps: number[];
  byCategory: Record<RecordCategory, number>;
  byFormat: Record<string, number>;
}

export interface DayBucket {
  date: string; // YYYY-MM-DD
  count: number;
  categories: Record<RecordCategory, number>;
  topTitles: string[];
  totalAmount: number;
  totalHours: number;
  recordIds: string[];
}

export interface MonthStats {
  month: number; // 1..12
  label: string;
  shortLabel: string;
  total: number;
  amountSum: number;
  hoursSum: number;
  byCategory: Record<RecordCategory, number>;
  frictionRatio: number;
  energyRatio: number;
  isCoverageGap: boolean;
}

export interface YearStats {
  year: number;
  totalRecords: number;
  nonPrivateCount: number;
  privateCount: number;
  totalAmount: number;
  totalHours: number;
  activeDays: number;
  monthsCovered: number[];
  coverageGaps: number[];
  peakMonth: { month: number; label: string; total: number } | null;
  quietestActiveMonth: { month: number; label: string; total: number } | null;
  heaviestFrictionMonth: { month: number; label: string; frictionCount: number } | null;
  months: MonthStats[];
  days: Record<string, DayBucket>;
  byCategory: Record<RecordCategory, number>;
  turningPoints: Array<{
    month: number;
    label: string;
    delta: number;
    direction: 'surge' | 'drop';
    note: string;
  }>;
}

export interface RevisionEntry {
  version: number;
  userChallenge: string;
  verdict: ChallengeVerdict;
  previousTitle: string;
  previousSummary: string;
  reasoning: string;
  updatedAt: string;
  evidenceIds: string[];
}

export interface InsightItem {
  id: string;
  kind: InsightKind;
  title: string;
  summary: string;
  whyItMatters: string;
  evidenceIds: string[];
  invalidIdsStripped?: string[];
  confidence: ConfidenceLevel;
  limitation: string;
  version: number;
  revisions: RevisionEntry[];
  relatedMonths?: number[];
}

export interface AnalysisResponse {
  executiveSummary: string;
  overallConfidence: ConfidenceLevel;
  model: string;
  generatedAt: string;
  analyzedRecordCount: number;
  excludedRecordCount: number;
  insights: InsightItem[];
  strippedTotalCount: number;
}

export interface AskMessage {
  id: string;
  question: string;
  answer: string;
  evidenceIds: string[];
  invalidIdsStripped?: string[];
  confidence: ConfidenceLevel;
  limitation: string;
  retrievedCount: number;
  sliceSummary: string;
  createdAt: string;
  model?: string;
}

export interface ChallengeResponse {
  verdict: ChallengeVerdict;
  updatedTitle: string;
  updatedSummary: string;
  reasoning: string;
  evidenceIds: string[];
  invalidIdsStripped?: string[];
  confidence: ConfidenceLevel;
  limitation: string;
  model: string;
}

export interface GoalItem {
  id: string;
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  objective: string;
  why: string;
  metric: string;
  target: string;
  firstAction: string;
  linkedEvidenceIds: string[];
  status: 'planned' | 'in_progress' | 'done';
  confidence?: ConfidenceLevel;
}

export interface PlanResponse {
  goals: GoalItem[];
  planningNote: string;
  model: string;
  generatedAt: string;
}

export interface PrivacyAuditResult {
  totalRecords: number;
  includedCount: number;
  excludedCount: number;
  excludedIds: string[];
  excludedFiles: string[];
  leakedIds: string[];
  isClean: boolean;
}

export const CATEGORY_LIST: RecordCategory[] = [
  'Projects/Work',
  'Health/Energy',
  'Finance/Expense',
  'Journal/Reflection',
  'Goals/Milestones',
  'Friction/Drains',
];

export const CATEGORY_COLORS: Record<RecordCategory, string> = {
  'Projects/Work': '#38BDF8',
  'Health/Energy': '#34D399',
  'Finance/Expense': '#FBBF24',
  'Journal/Reflection': '#A78BFA',
  'Goals/Milestones': '#60A5FA',
  'Friction/Drains': '#FB7185',
};

export const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
