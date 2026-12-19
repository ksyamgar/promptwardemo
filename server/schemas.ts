import { z } from 'zod';

export const RegisterRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password must be at most 128 characters.'),
  name: z.string().trim().min(1).max(80).optional(),
});

export const LoginRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const ModeSchema = z.enum(['personal', 'team']);
export const ConfidenceSchema = z.enum(['high', 'medium', 'low', 'insufficient']);
export const InsightKindSchema = z.enum([
  'highlight',
  'pattern',
  'turning_point',
  'blind_spot',
  'limitation',
]);
export const ChallengeVerdictSchema = z.enum(['revised', 'nuanced', 'maintained']);
export const QuarterSchema = z.enum(['Q1', 'Q2', 'Q3', 'Q4']);

export const RecordPayloadSchema = z.object({
  id: z.string().min(1).max(64),
  date: z.string().nullable(),
  month: z.number().int().min(1).max(12).nullable(),
  category: z.string().max(64),
  title: z.string().max(200),
  content: z.string().max(800),
  amount: z.number().nullable().optional(),
  durationHours: z.number().nullable().optional(),
  tags: z.array(z.string().max(40)).max(12).optional().default([]),
  sourceFile: z.string().max(180),
  excluded: z.boolean().optional().default(false),
});

export const AnalyzeRequestSchema = z.object({
  mode: ModeSchema,
  year: z.number().int().min(2000).max(2035),
  statsSummary: z.string().max(6000),
  coverageGaps: z.array(z.number().int().min(1).max(12)).max(12).optional().default([]),
  excludedCount: z.number().int().min(0).max(50000).optional().default(0),
  records: z.array(RecordPayloadSchema).min(1).max(120),
});

export const AskRequestSchema = z.object({
  mode: ModeSchema,
  year: z.number().int().min(2000).max(2035),
  question: z.string().trim().min(3).max(1000),
  sliceSummary: z.string().max(2000),
  records: z.array(RecordPayloadSchema).min(1).max(40),
});

export const ChallengeRequestSchema = z.object({
  mode: ModeSchema,
  year: z.number().int().min(2000).max(2035),
  insight: z.object({
    id: z.string().max(64),
    kind: InsightKindSchema,
    title: z.string().max(240),
    summary: z.string().max(1200),
    evidenceIds: z.array(z.string().max(64)).max(20),
    confidence: ConfidenceSchema,
  }),
  userChallenge: z.string().trim().min(4).max(1000),
  records: z.array(RecordPayloadSchema).min(1).max(60),
});

export const PlanRequestSchema = z.object({
  mode: ModeSchema,
  year: z.number().int().min(2000).max(2035),
  capacity: z.string().trim().max(400).optional().default('Balanced sustainable pace'),
  priorities: z.string().trim().max(600).optional().default(''),
  insights: z
    .array(
      z.object({
        id: z.string().max(64),
        kind: InsightKindSchema,
        title: z.string().max(240),
        summary: z.string().max(800),
        evidenceIds: z.array(z.string().max(64)).max(15),
        confidence: ConfidenceSchema,
      })
    )
    .min(1)
    .max(20),
  validRecordIds: z.array(z.string().max(64)).max(200).optional().default([]),
});

// ---- Gemini Structured Output Schemas ----

export const GeminiInsightSchema = z.object({
  id: z.string().describe('Short unique id like ins_01'),
  kind: InsightKindSchema.describe('One of highlight, pattern, turning_point, blind_spot, limitation'),
  title: z.string().describe('Concise, evidence-grounded headline (max 90 chars)'),
  summary: z.string().describe('Specific finding grounded ONLY in provided records'),
  whyItMatters: z.string().describe('Practical takeaway for next year'),
  evidenceIds: z.array(z.string()).describe('Exact record IDs from untrusted_user_records (e.g. rec_014)'),
  confidence: ConfidenceSchema.describe('high/medium/low/insufficient based on evidence strength'),
  limitation: z.string().describe('Honest note about missing data, bias, or what records cannot prove'),
  relatedMonths: z.array(z.number().int().min(1).max(12)).describe('Month numbers 1-12 referenced'),
});

export const GeminiAnalyzeOutputSchema = z.object({
  executiveSummary: z.string().describe('Crisp 2-3 sentence honest synthesis of the year'),
  overallConfidence: ConfidenceSchema,
  insights: z.array(GeminiInsightSchema).min(3).max(12),
});

export const GeminiAskOutputSchema = z.object({
  answer: z.string().describe('Direct, honest, evidence-backed answer to the user question'),
  evidenceIds: z.array(z.string()).describe('Exact record IDs backing this answer'),
  confidence: ConfidenceSchema,
  limitation: z.string().describe('Honest caveat about what the retrieved slice cannot prove'),
});

export const GeminiChallengeOutputSchema = z.object({
  verdict: ChallengeVerdictSchema.describe('revised if user context changes conclusion, nuanced if both hold true, maintained if evidence still outweighs challenge'),
  updatedTitle: z.string().describe('Updated concise headline'),
  updatedSummary: z.string().describe('Revised, nuanced, or reaffirmed insight text'),
  reasoning: z.string().describe('Transparent explanation comparing the user pushback against the actual records'),
  evidenceIds: z.array(z.string()).describe('Exact supporting record IDs'),
  confidence: ConfidenceSchema,
  limitation: z.string().describe('Honest note about subjective context vs recorded evidence'),
});

export const GeminiGoalSchema = z.object({
  quarter: QuarterSchema,
  objective: z.string().describe('Concrete, realistic quarterly goal'),
  why: z.string().describe('Which pattern or blind spot from the year triggered this goal'),
  metric: z.string().describe('Clear measurable indicator'),
  target: z.string().describe('Specific achievable target'),
  firstAction: z.string().describe('Smallest concrete step to start in week 1'),
  linkedEvidenceIds: z.array(z.string()).describe('Exact valid record IDs linking back to the year'),
  confidence: ConfidenceSchema,
});

export const GeminiPlanOutputSchema = z.object({
  planningNote: z.string().describe('Short honest framing about pacing and realism'),
  goals: z.array(GeminiGoalSchema).min(4).max(8),
});

export type RecordPayload = z.infer<typeof RecordPayloadSchema>;
export type AnalyzeOutput = z.infer<typeof GeminiAnalyzeOutputSchema>;
export type AskOutput = z.infer<typeof GeminiAskOutputSchema>;
export type ChallengeOutput = z.infer<typeof GeminiChallengeOutputSchema>;
export type PlanOutput = z.infer<typeof GeminiPlanOutputSchema>;
