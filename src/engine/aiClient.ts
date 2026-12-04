import type { DialectId } from './types';

export async function callAI<T = Record<string, unknown>>(
  type: string,
  context: Record<string, unknown> & {
    dialect?: DialectId;
    familyMode?: boolean;
    roundMemory?: string[];
  },
): Promise<T> {
  const response = await fetch('/api/ai/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, context }),
  });

  const payload = (await response.json()) as {
    ok?: boolean;
    data?: T;
    error?: string;
  };

  if (!response.ok || !payload.ok || !payload.data) {
    throw new Error(payload.error || 'تعذر الاتصال بالمقدّم الذكي.');
  }

  return payload.data;
}
