// Talks to the Python gateway (/api/chat) that sits in front of the phone-hosted model.
export type LlmMode = 'off' | 'unmatched' | 'all-typed';

/** off = never call the gateway; unmatched = only when the scripted bot has no answer; all-typed = every typed question that is not an action word. */
export const LLM_MODE = ((import.meta.env.VITE_LLM_MODE as string | undefined) ?? 'unmatched') as LlmMode;

/** The browser gives up after 3 minutes (the gateway's own deadline is 180 s; this is just a safety net). */
export const LLM_TIMEOUT_MS = 185_000;

export type GatewayStatus = 'ok' | 'refused' | 'busy' | 'timeout' | 'offline' | 'rate_limited' | 'error';
export type GatewayResult = { status: GatewayStatus; answer?: string | null; section?: string | null; source?: string | null };

export async function askGateway(question: string, signal: AbortSignal): Promise<GatewayResult> {
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
      signal,
    });
    if (!res.ok) return { status: 'error' };
    const data = (await res.json()) as GatewayResult;
    return data && typeof data.status === 'string' ? data : { status: 'error' };
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return { status: 'timeout' };
    return { status: 'error' };
  }
}

export const TIMEOUT_TEXT =
  'It’s taking too much time to answer, and I don’t have that kind of time. Try later! Like… never. JK, come back after some time.';

export const GUARDRAIL_TEXT =
  'That’s beyond my expertise, and you’re going out of my guardrails. 🚧 This refusal is intentional, not an AI glitch. Sagar is smart that way. I can help with his experience, projects, results, skills, education, contact details, and testing in general.';
export const GUARDRAIL_CHIPS = ['What did he build?', 'Where has he worked?', 'What is regression testing?'];

export const GENERAL_NOTE = '\n\n(A quick answer from my small AI brain, not from Sagar’s resume, so it could be wrong.)';
