import { GoogleGenAI } from '@google/genai';
import type { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

export class GeminiApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 502, code = 'GEMINI_ERROR') {
    super(message);
    this.name = 'GeminiApiError';
    this.status = status;
    this.code = code;
  }
}

export function getConfiguredModel(): string {
  const raw = (process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim();
  return raw || 'gemini-3.8-flash';
}

export function isGeminiConfigured(): boolean {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return key.length > 10 && !key.includes('your_gemini_api_key');
}

function stripSchemaMeta(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(stripSchemaMeta);
  }
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (k === '$schema' || k === 'additionalProperties') continue;
      out[k] = stripSchemaMeta(v);
    }
    return out;
  }
  return node;
}

export async function generateStructuredJson<T>(params: {
  systemInstruction: string;
  prompt: string;
  schema: z.ZodType<T>;
  schemaName: string;
}): Promise<{ data: T; model: string }> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey.includes('your_gemini_api_key')) {
    throw new GeminiApiError(
      'GEMINI_API_KEY is not configured on the server. Add your real key to .env (local) or Cloud Run env vars to run AI reasoning. Your deterministic stats remain visible.',
      503,
      'MISSING_API_KEY'
    );
  }

  const model = getConfiguredModel();
  const ai = new GoogleGenAI({ apiKey });

  const jsonSchema = stripSchemaMeta(
    zodToJsonSchema(params.schema, {
      $refStrategy: 'none',
    })
  ) as Record<string, unknown>;

  let rawResponseText = '';

  try {
    // Do NOT pass temperature/top_p/top_k (ignored on gemini-3.8-flash)
    const response = await ai.models.generateContent({
      model,
      contents: params.prompt,
      config: {
        systemInstruction: params.systemInstruction,
        responseMimeType: 'application/json',
        responseJsonSchema: jsonSchema,
      },
    });

    rawResponseText = (response.text ?? '').trim();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const lower = msg.toLowerCase();
    if (lower.includes('429') || lower.includes('quota') || lower.includes('rate limit') || lower.includes('resource_exhausted')) {
      throw new GeminiApiError(
        `Gemini API rate limit reached on ${model}. Wait a few seconds and click Retry — no fake fallback output was generated.`,
        429,
        'RATE_LIMITED'
      );
    }
    if (lower.includes('api_key') || lower.includes('api key') || lower.includes('401') || lower.includes('403')) {
      throw new GeminiApiError(
        'Gemini API authentication failed. Please verify GEMINI_API_KEY on the server.',
        401,
        'AUTH_FAILED'
      );
    }
    if (lower.includes('not found') || lower.includes('404')) {
      throw new GeminiApiError(
        `Gemini model "${model}" was not found or unavailable for this key. Check GEMINI_MODEL on the server.`,
        502,
        'MODEL_NOT_FOUND'
      );
    }
    throw new GeminiApiError(
      `Gemini request failed: ${msg.slice(0, 220)}. Click Retry to try again.`,
      502,
      'UPSTREAM_FAILURE'
    );
  }

  if (!rawResponseText) {
    throw new GeminiApiError(
      'Gemini returned an empty response. Click Retry to run the analysis again.',
      502,
      'EMPTY_RESPONSE'
    );
  }

  let parsedJson: unknown;
  try {
    const cleaned = rawResponseText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '');
    parsedJson = JSON.parse(cleaned);
  } catch {
    throw new GeminiApiError(
      'Gemini returned non-JSON output that failed parsing. Click Retry to regenerate.',
      502,
      'INVALID_JSON'
    );
  }

  const validated = params.schema.safeParse(parsedJson);
  if (!validated.success) {
    throw new GeminiApiError(
      'Gemini response did not match the strict evidence schema. Click Retry to regenerate.',
      502,
      'SCHEMA_VALIDATION_FAILED'
    );
  }

  return { data: validated.data, model };
}
