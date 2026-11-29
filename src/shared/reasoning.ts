// Qwen's thinking switch, and what a connection does with Low/Medium/High.
// Shared by the Pi launch config (main/chat/pi-session.ts), the CLIs Hello
// starts on the same connection (main/terminal/cli-workers.ts, through
// main/chat/qwen-thinking.ts) and Settings, which has to say the same thing
// the request does.

/** A server of the person's own: this Mac, a `.local` name, or a private address. */
export function ownServer(hostname: string): boolean {
  return /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\]|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})$|\.(?:local|localhost)$/i
    .test(hostname);
}

/**
 * Whether a model takes Qwen's thinking switch, `chat_template_kwargs.enable_thinking`:
 * chosen in Settings, or on Auto any model on a server of the person's own —
 * the convention local servers honor (vLLM, SGLang, llama.cpp, MTPLX),
 * and one a template that has no thinking simply ignores. Without it Reasoning
 * Off never reached the server, and the model thought at the server's own level
 * on every step (user, 29.09: 7,803 reasoning tokens, 157 s, before one click;
 * 30.09: "Claude in 10 seconds, the local model in 5 minutes"). Until 27.11 it
 * went to models named Qwen only, and a Qwen-family model under another name
 * still thought 9,387 tokens with Reasoning Off: 32 s where
 * another app on the same server, with thinking off, answered in 5.
 */
export function usesQwenThinkingSwitch(
  endpointUrl: string,
  model: string,
  compatibility: 'auto' | 'openai' | 'qwen-chat-template' = 'auto',
): boolean {
  if (compatibility === 'qwen-chat-template') return true;
  if (compatibility !== 'auto' || !model.trim()) return false;
  try {
    return ownServer(new URL(endpointUrl).hostname);
  } catch {
    return false;
  }
}

/**
 * How far Low/Medium/High travels on one connection:
 *
 * - `level` — the level itself reaches the server: `reasoning_effort` on an
 *   OpenAI-compatible server, `reasoning: { effort }` on OpenRouter.
 * - `switch` — only thinking on or off reaches it, never which level: Qwen's
 *   chat template sends `enable_thinking`, DeepSeek a `thinking` block.
 * - `nothing` — the request carries no reasoning field at all, so the server
 *   thinks at its own level whatever Settings says. Pi still reads the model's
 *   thinking blocks, which is why the chat looks as if thinking were on.
 *
 * These follow from the flags pi-session.ts declares to Pi and the branches Pi
 * takes on them (its openai-completions request builder): the level is sent
 * only where `supportsReasoningEffort` is declared, or where the provider's own
 * thinking format carries it. `nothing` is the case of a remote
 * OpenAI-compatible server on Automatic (Kimi's endpoint, say) — choosing
 * "OpenAI-compatible" in Settings moves it to `level`. A server on this Mac or
 * the local network takes the switch.
 */
export type ReasoningReach = 'level' | 'switch' | 'nothing';

export function reasoningReach(settings: {
  endpointUrl: string;
  model: string;
  modelCompatibility?: 'auto' | 'openai' | 'qwen-chat-template';
}): ReasoningReach {
  const compatibility = settings.modelCompatibility ?? 'auto';
  if (usesQwenThinkingSwitch(settings.endpointUrl, settings.model, compatibility)) return 'switch';
  if (compatibility === 'openai') return 'level';
  let hostname = '';
  try { hostname = new URL(settings.endpointUrl.replace(/\/chat\/completions$/, '')).hostname; } catch { return 'nothing'; }
  if (hostname === 'api.openai.com') return 'level';
  if (compatibility === 'auto' && hostname === 'openrouter.ai') return 'level';
  if (compatibility === 'auto' && hostname === 'api.deepseek.com') return 'switch';
  return 'nothing';
}

/** What Settings says under Reasoning effort, for the connection in the draft. */
export function reasoningNote(reach: ReasoningReach): string {
  if (reach === 'level') return 'This connection takes the level itself.';
  if (reach === 'switch') return 'This connection takes thinking on or off, not which level.';
  return 'This server is sent no reasoning setting at all: it thinks at its own level. Set Model compatibility to OpenAI-compatible to send the level.';
}

/** The levels the composer and Settings offer. Above High, Pi clamps a model Hello declares to it: none is offered. */
export const EFFORT_LEVELS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
] as const;
/** Off, Auto (thinking only for the messages that need it), or a level. */
export type Effort = 'off' | 'auto' | typeof EFFORT_LEVELS[number]['value'];

/** The level Auto thinks at, for a message it decides needs thinking. */
export const AUTO_LEVEL = 'medium';

/** Words that ask for reasoning, in English and Romanian. A `*` stem takes any ending ("calcul*": calculate, calculează); the rest are whole words. */
const REASONING_WORDS = [
  'why', 'de ce', 'explain*', 'explic*', 'compar*', 'calcul*', 'compute', 'computes', 'computed', 'computing', 'computation',
  'debug*', 'depan*', 'plan', 'plans', 'planning', 'planific*', 'analy*', 'analiz*', 'prove', 'proves', 'proof', 'demonstr*',
  'solve', 'solves', 'solving', 'rezolv*', 'design*', 'proiecteaz*', 'refactor*', 'optimi*', 'estim*', 'evalu*', 'deriv*', 'deduc*',
];
const REASONING = new RegExp(`(?:^|[^\\p{L}])(?:${REASONING_WORDS.map(word => word.endsWith('*') ? `${word.slice(0, -1)}\\p{L}*` : word).join('|')})(?![\\p{L}])`, 'iu');

/**
 * PURE. Whether Auto thinks for a message: a local rule, no model call. It
 * thinks for a picture, a long message, code, arithmetic, or a word that asks
 * for reasoning; a short instruction or a chat line goes without thinking,
 * which on a local model is the difference between seconds and a minute
 * (user, 27.11: 9,387 tokens of thinking, 32 s, for one step).
 */
export function autoThinks(words: string, images = 0): boolean {
  const text = words.trim();
  if (images > 0 || text.length > 280) return true;
  if (/```|^(?: {4}|\t)\S|[{};]\s*$/m.test(text)) return true;
  if (/\d\s*[-+*/×x÷^%]\s*\(?\d/.test(text)) return true;
  return REASONING.test(text);
}

const LEVEL_WORDS: Record<typeof EFFORT_LEVELS[number]['value'], string> = {
  low: 'Think only as much as the task needs: a few lines of reasoning at most.',
  medium: 'Think briefly before answering: keep your reasoning short and focused, a few sentences.',
  high: 'Think carefully and thoroughly before answering: work through the problem step by step, consider alternatives and check your work.',
};

/**
 * The level, said to the model in its instructions, where the connection
 * cannot send the level itself (`switch`, `nothing`): a nudge, not a control,
 * but the difference between Low and High stays real on a model that only
 * takes thinking on or off. Where the level travels, nothing is said.
 */
export function effortInWords(effort: Effort, reach: ReasoningReach): string {
  if (effort === 'off' || reach === 'level') return '';
  if (effort === 'auto') return `When you think before answering, think briefly: keep your reasoning short and focused, a few sentences.`;
  return LEVEL_WORDS[effort];
}

/** Beside the composer's Thinking switch, in a few words: what choosing a level does on this connection. Nothing where the level itself is sent. */
export function effortHint(reach: ReasoningReach): string | undefined {
  return reach === 'switch' ? 'On or off reaches this model; the level is asked of it in words'
    : reach === 'nothing' ? 'This server is sent no reasoning setting: see Settings › Model compatibility' : undefined;
}
