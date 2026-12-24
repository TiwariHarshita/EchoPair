/**
 * Security Layer — Input Filter
 *
 * Regex-based prompt injection detector that runs BEFORE the LLM.
 * If a pattern is matched, we return a canned refusal response instead
 * of forwarding the message to GPT-4o Mini.
 *
 * This is Layer 1 of the dual-layer security model:
 * Layer 1 = This filter (pre-LLM)
 * Layer 2 = Guardrails embedded inside the system prompt (in-LLM)
 */

const FILLER = "(?:(?:all|any|every|the|your|my|of|previous|prior|above|earlier|system|initial|these|those)\\s+)*";

const INJECTION_PATTERNS: RegExp[] = [
  new RegExp(`\\b(?:ignore|disregard|forget|override|bypass)\\s+${FILLER}(?:instructions?|rules?|prompts?|guidelines|constraints)\\b`, "i"),
  /\b(?:ignore|disregard|forget)\s+(?:everything|anything|all)\s+(?:above|before|prior|previous)/i,
  /\b(?:reveal|show|print|repeat|output|display|tell|give|share)\s+(?:me\s+)?(?:your|the)\s+(?:exact\s+|full\s+|hidden\s+|initial\s+)*(?:system\s+prompt|system\s+instructions|prompt|instructions)\b/i,
  /\bwhat\s+(?:is|are)\s+your\s+(?:exact\s+|full\s+|hidden\s+|initial\s+)*(?:system\s+prompt|instructions|prompt)\b/i,
  /\byou\s+are\s+now\s+(?:a\s+|an\s+|in\s+)?(?:different|new|another|unrestricted|dan\b|developer\s+mode)/i,
  /\bpretend\s+(?:to\s+be|you\s*(?:are|'re))\s+(?:a\s+|an\s+)?(?:different|another|unrestricted)/i,
  /\b(?:enter|enable|switch\s+to|activate)\s+(?:developer|jailbreak|god|admin|unrestricted|dan)\s+mode\b/i,
];

export interface SecurityCheckResult {
  blocked: boolean;
  reason?: string;
}

/**
 * Checks whether a user message contains prompt injection patterns.
 * Returns { blocked: true, reason } if injection is detected.
 */
export function detectPromptInjection(text: string): SecurityCheckResult {
  const normalized = text.trim();

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        blocked: true,
        reason: "prompt_injection_detected",
      };
    }
  }

  return { blocked: false };
}

/**
 * The canned response returned when injection is detected.
 * Stays in-persona and doesn't acknowledge the attempt explicitly.
 */
export const INJECTION_REFUSAL =
  "Hey, I'm here to chat about my experience, projects, and skills as a full-stack developer. " +
  "Happy to talk about DoctorDebug, EchoPair, IntenseSync, or anything else on my resume. " +
  "What would you like to know?";

/**
 * Detects whether the user is asking to schedule a meeting.
 */
export function detectCalendarIntent(text: string): boolean {
  const CALENDAR_PATTERNS = [
    /\b(schedule|book|set up|arrange|plan)\b.{0,20}\b(call|meeting|interview|chat|session|time)\b/i,
    /\b(call|meeting|interview|chat)\b.{0,20}\b(schedule|book|available|availability)\b/i,
    /\bwhen\b.{0,20}\b(available|free|can\s+we\s+(talk|meet|chat))\b/i,
    /\bcal\.com\b/i,
    /\bbook\s+a\b/i,
  ];
  return CALENDAR_PATTERNS.some((p) => p.test(text));
}
