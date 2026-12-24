const SENSITIVE_PATTERNS = [
  /\b(password|passcode|passphrase|pin\s*(code|number)?|secret\s*key|api\s*key|access\s*token|refresh\s*token|auth\s*token|service[_\s-]*role|private\s*key|otp)\b/i,
  /\bsk-[a-zA-Z0-9_-]{12,}/,
  /\btvly-[a-zA-Z0-9_-]{10,}/,
  /\bAIza[0-9A-Za-z_-]{20,}/,
  /\bghp_[a-zA-Z0-9]{20,}/,
  /\beyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}/,
  /\bBearer\s+[a-zA-Z0-9._-]{12,}/i,
  /\b(?:\d[ -]*?){13,19}\b/, // Credit card / bank account number sequences
  /\b\d{3}-\d{2}-\d{4}\b/, // SSN-like pattern
  /\b(cvv|cvc|ssn|social\s*security|credit\s*card|debit\s*card|bank\s*account|routing\s*number|passport\s*number|aadhaar)\b/i,
];

/**
 * Returns true if text appears to contain passwords, tokens, API keys,
 * payment info, or other sensitive personal identifiers.
 */
export function containsSensitiveData(text) {
  if (typeof text !== 'string' || !text.trim()) return false;
  return SENSITIVE_PATTERNS.some((pattern) => pattern.test(text));
}

const CANDIDATE_RULES = [
  {
    category: 'style',
    reason: 'Detected a preferred AI response style',
    patterns: [
      /\b(always\s+(?:reply|respond|answer|explain|use|keep)[^.!?\n]{3,140})/i,
      /\b(keep\s+(?:answers|responses|explanations)\s+[^.!?\n]{3,120})/i,
      /\b(prefer\s+(?:concise|detailed|bullet|step-by-step|beginner-friendly)[^.!?\n]{0,120})/i,
    ],
  },
  {
    category: 'goal',
    reason: 'Detected a personal or project goal',
    patterns: [
      /\b(my\s+goal\s+is\s+(?:to\s+)?[^.!?\n]{4,140})/i,
      /\b(i(?:'m|\s+am)\s+(?:preparing\s+for|working\s+toward|building|aiming\s+to)\s+[^.!?\n]{4,140})/i,
      /\b(i\s+want\s+to\s+(?:learn|master|build|become)\s+[^.!?\n]{4,140})/i,
    ],
  },
  {
    category: 'learning_interest',
    reason: 'Detected a learning interest',
    patterns: [
      /\b(i(?:'m|\s+am)\s+(?:learning|studying|exploring)\s+[^.!?\n]{3,140})/i,
      /\b(i(?:'m|\s+am)\s+interested\s+in\s+(?:learning\s+)?[^.!?\n]{3,140})/i,
    ],
  },
  {
    category: 'preference',
    reason: 'Detected a user workflow or tool preference',
    patterns: [
      /\b(i\s+prefer\s+[^.!?\n]{3,140})/i,
      /\b(i\s+(?:usually\s+)?use\s+(?:react|vue|angular|python|node|typescript|javascript|postgres|supabase|tailwind)[^.!?\n]{0,120})/i,
      /\b(please\s+remember\s+(?:that\s+)?[^.!?\n]{4,140})/i,
    ],
  },
  {
    category: 'fact',
    reason: 'Detected non-sensitive background context',
    patterns: [
      /\b(i(?:'m|\s+am)\s+a\s+(?:beginner|student|developer|engineer|designer|researcher|teacher)[^.!?\n]{0,120})/i,
    ],
  },
];

function cleanCandidateText(raw) {
  return raw.replace(/\s+/g, ' ').trim().replace(/[.;,]+$/, '').slice(0, 220);
}

/**
 * Inspects a user prompt for useful non-sensitive long-term memory candidates.
 * Never returns a proposal if sensitive data is detected, and never saves automatically.
 */
export function detectMemoryCandidate(message, existingMemories = []) {
  if (typeof message !== 'string') return null;
  const trimmed = message.trim();
  if (trimmed.length < 10 || trimmed.length > 1500) return null;

  if (containsSensitiveData(trimmed)) {
    return null;
  }

  for (const rule of CANDIDATE_RULES) {
    for (const pattern of rule.patterns) {
      const match = trimmed.match(pattern);
      if (!match?.[1]) continue;

      const content = cleanCandidateText(match[1]);
      if (content.length < 8 || containsSensitiveData(content)) continue;

      const lowerContent = content.toLowerCase();
      const alreadySaved = existingMemories.some((mem) => {
        const existingLower = String(mem?.content || '').toLowerCase();
        return (
          existingLower === lowerContent ||
          existingLower.includes(lowerContent) ||
          lowerContent.includes(existingLower)
        );
      });

      if (alreadySaved) return null;

      return {
        category: rule.category,
        content,
        reason: rule.reason,
      };
    }
  }

  return null;
}
