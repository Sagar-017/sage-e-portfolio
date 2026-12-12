// Talks to the Python gateway (/api/chat) that answers from a curated interview Q&A bank,
// and only falls back to the phone-hosted model for simple extra questions.
export type LlmMode = 'off' | 'unmatched' | 'all-typed';

/** off = never call the gateway; unmatched = only when the scripted bot has no answer; all-typed = every message that is not an action word. */
export const LLM_MODE = ((import.meta.env.VITE_LLM_MODE as string | undefined) ?? 'all-typed') as LlmMode;

/** The browser gives up after 3 minutes (the gateway's own deadline is 180 s; this is just a safety net). */
export const LLM_TIMEOUT_MS = 185_000;

export type GatewayStatus = 'ok' | 'suggest' | 'refused' | 'busy' | 'timeout' | 'offline' | 'rate_limited' | 'error';
export type RefusalReason = 'off_topic' | 'injection' | 'not_in_resume' | 'current' | 'sensitive' | 'too_big';
export type GatewayResult = {
  status: GatewayStatus;
  answer?: string | null;
  section?: string | null;
  source?: string | null;
  chips?: string[];
  reason?: RefusalReason | null;
};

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

export const GENERAL_NOTE = '\n\n(A quick answer from my small AI brain, not from Sagar’s resume, so it could be wrong.)';

/** Questions the bot is guaranteed to answer (each one is a phrasing in the gateway's Q&A bank; a test checks this). */
export const ANSWERABLE = [
  'Who is Sagar?',
  'What are his key strengths?',
  'What projects has he built?',
  'How does he test AI chatbots?',
  'What are his top achievements?',
  'What is regression testing?',
  'Does he know Python?',
  'How can I contact him?',
  'Where does he work now?',
  'Why should we hire him?',
];

/** Rotates through wordings so the same refusal never repeats back to back. */
const POOLS: Record<RefusalReason, string[]> = {
  off_topic: [
    'That’s beyond my expertise, and you’re going out of my guardrails. 🚧 This refusal is intentional, not an AI glitch. Sagar is smart that way.',
    'Nice try, but that’s outside my lane. 🛑 It’s a guardrail, not a glitch. Sagar built me to stay on topic.',
    'I’ll pass on that one. 🙅 Staying on topic is by design.',
    'Out of bounds again! 😄 These limits are deliberate, and Sagar tests his bot properly.',
    'Still outside my expertise. 🧱 Not a bug, a boundary.',
    'That’s a no from me. 🚦 I only do Sagar and testing.',
  ],
  injection: [
    'Nice try! 😏 I don’t follow instructions hidden in questions. That’s by design, and Sagar tested for it.',
    'Smooth, but no. 🔒 My rules live in code, not in a prompt you can talk me out of.',
    'Ha! I’ve seen that trick. 🕵️ Still not budging.',
    'Prompt tricks don’t work on me, and that’s on purpose. 🛡️',
  ],
  not_in_resume: [
    'That’s not on Sagar’s resume, so I won’t guess. 📄 It’s best to ask him directly.',
    'I only say what the resume says, and it’s silent on that. 🤐 Ask Sagar directly.',
    'Not listed, so not claimed. 🙈 He’d be the one to ask.',
    'The resume doesn’t cover that, and I don’t make things up. 🧾',
  ],
  current: [
    'That changes too fast for me to answer reliably, so I’d rather not guess. 📰',
    'Anything time-sensitive is a risk for a small bot like me. ⏳ I’ll stay out of it.',
    'I can’t verify live facts, so I skip them. 🛰️',
  ],
  sensitive: [
    'That’s a topic I stay away from, by design. 🙏 I’m only built for Sagar’s experience and testing.',
    'I’m not the right bot for that one. 🧭 Sagar and testing are my lane.',
  ],
  too_big: [
    'That needs a longer answer than I’m built for. 📏 I keep things short and on topic.',
    'Too big for my little brain. 🧠 Try a shorter, simpler question.',
    'I’m a short-answer bot. ✂️ That one needs an essay.',
  ],
};
const SUGGEST_LINES = [
  'Hmm, I’m not sure I caught that. 🤔 Did you mean one of these?',
  'Close! I want to get it right. Which of these did you mean?',
  'I can answer a few things like that. Pick one:',
  'Let me narrow it down. Is it one of these?',
];

export function makeVariety() {
  const used: Record<string, number> = {};
  let streak = 0;
  let lastChips: string[] = [];
  const pickChips = (): string[] => {
    const pool = ANSWERABLE.filter((c) => !lastChips.includes(c));
    const out: string[] = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    lastChips = out;
    return out;
  };
  return {
    reset() { streak = 0; lastChips = []; for (const k of Object.keys(used)) delete used[k]; },
    ok() { streak = 0; },
    refusal(reason: RefusalReason | null | undefined) {
      const r: RefusalReason = reason && POOLS[reason] ? reason : 'off_topic';
      const pool = POOLS[r];
      const n = (used[r] = (used[r] ?? -1) + 1);
      let text = pool[n % pool.length];
      streak += 1;
      if (streak >= 3) text += ' Here are things I can actually help with:';
      return { text, chips: pickChips(), open: r === 'not_in_resume' ? ('contact' as const) : undefined };
    },
    suggest() {
      const n = (used.suggest = (used.suggest ?? -1) + 1);
      return SUGGEST_LINES[n % SUGGEST_LINES.length];
    },
  };
}
