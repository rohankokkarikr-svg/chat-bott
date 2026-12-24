import { AiServiceError } from './ai/aiErrors.js';
import { createUserSupabaseClient } from './supabaseUserClient.js';

export const ALLOWED_THEMES = ['dark', 'light'];

export const ALLOWED_PERSONALITIES = [
  'General Assistant',
  'Coding Expert',
  'Study Tutor',
  'Professional Writer',
  'Research Assistant',
  'Creative Assistant',
];

export const ALLOWED_RESPONSE_LENGTHS = ['Concise', 'Balanced', 'Detailed'];

export const ALLOWED_LANGUAGES = [
  'English',
  'Spanish',
  'French',
  'German',
  'Hindi',
  'Portuguese',
  'Japanese',
];

export const DEFAULT_USER_SETTINGS = {
  theme: 'dark',
  aiPersonality: 'General Assistant',
  responseLength: 'Balanced',
  preferredLanguage: 'English',
  customInstructions: '',
  memoryEnabled: true,
  voiceEnabled: true,
};

const PERSONALITY_PROMPTS = {
  'General Assistant':
    'Act as a reliable, clear, well-structured assistant across everyday questions and workflows.',
  'Coding Expert':
    'Act as an experienced software engineer. Provide clean, idiomatic, production-ready code, note edge cases, and explain trade-offs concisely.',
  'Study Tutor':
    'Act as a patient, encouraging tutor. Break complex ideas down step by step, use intuitive analogies, and include quick check-for-understanding prompts.',
  'Professional Writer':
    'Act as an editorial communication specialist. Write crisp, persuasive, audience-appropriate prose with strong structure and zero fluff.',
  'Research Assistant':
    'Act as an analytical research partner. Compare perspectives systematically, cite evidence carefully, highlight uncertainty, and summarize findings clearly.',
  'Creative Assistant':
    'Act as an imaginative brainstorming partner. Offer original angles, vivid concepts, and structured creative options without losing clarity.',
};

export function buildPersonalizedInstruction({
  baseInstruction,
  settings,
  personalityOverride,
} = {}) {
  const effective = { ...DEFAULT_USER_SETTINGS, ...(settings || {}) };
  const activePersonality = ALLOWED_PERSONALITIES.includes(personalityOverride)
    ? personalityOverride
    : effective.aiPersonality;

  const personalityGuide =
    PERSONALITY_PROMPTS[activePersonality] || PERSONALITY_PROMPTS['General Assistant'];

  const blocks = [];
  if (baseInstruction && typeof baseInstruction === 'string' && baseInstruction.trim()) {
    blocks.push(baseInstruction.trim());
  }

  blocks.push(
    `Personalization profile:\n- Active AI personality: ${activePersonality} (${personalityGuide})\n- Preferred response length: ${effective.responseLength}\n- Preferred language: ${effective.preferredLanguage}`
  );

  if (effective.customInstructions && effective.customInstructions.trim()) {
    const cleanInstructions = effective.customInstructions
      .replace(/<\/?user_custom_instructions>/gi, '')
      .trim();
    if (cleanInstructions) {
      blocks.push(
        `<user_custom_instructions>\n${cleanInstructions}\n</user_custom_instructions>`
      );
    }
  }

  return blocks.join('\n\n');
}

function normalizeSettingsRow(row) {
  if (!row) return { ...DEFAULT_USER_SETTINGS };
  return {
    theme: ALLOWED_THEMES.includes(row.theme) ? row.theme : DEFAULT_USER_SETTINGS.theme,
    aiPersonality: ALLOWED_PERSONALITIES.includes(row.ai_personality)
      ? row.ai_personality
      : DEFAULT_USER_SETTINGS.aiPersonality,
    responseLength: ALLOWED_RESPONSE_LENGTHS.includes(row.response_length)
      ? row.response_length
      : DEFAULT_USER_SETTINGS.responseLength,
    preferredLanguage: ALLOWED_LANGUAGES.includes(row.preferred_language)
      ? row.preferred_language
      : DEFAULT_USER_SETTINGS.preferredLanguage,
    customInstructions:
      typeof row.custom_instructions === 'string' ? row.custom_instructions : '',
    memoryEnabled:
      typeof row.memory_enabled === 'boolean'
        ? row.memory_enabled
        : DEFAULT_USER_SETTINGS.memoryEnabled,
    voiceEnabled:
      typeof row.voice_enabled === 'boolean'
        ? row.voice_enabled
        : DEFAULT_USER_SETTINGS.voiceEnabled,
    updatedAt: row.updated_at || null,
  };
}

/**
 * Persists and validates user personalization preferences in `user_settings`.
 */
export function createSettingsService(getDb = createUserSupabaseClient) {
  return {
    async getSettings({ userId, accessToken }) {
      const db = getDb(accessToken);
      const { data, error } = await db
        .from('user_settings')
        .select(
          'theme, ai_personality, response_length, preferred_language, custom_instructions, memory_enabled, voice_enabled, updated_at'
        )
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        throw new AiServiceError('Failed to load user settings.', {
          statusCode: 500,
          code: 'SETTINGS_FETCH_FAILED',
        });
      }

      return normalizeSettingsRow(data);
    },

    async updateSettings({
      userId,
      accessToken,
      theme,
      aiPersonality,
      responseLength,
      preferredLanguage,
      customInstructions,
      memoryEnabled,
      voiceEnabled,
    }) {
      const updates = {};

      if (theme !== undefined) {
        if (!ALLOWED_THEMES.includes(theme)) {
          throw new AiServiceError(`theme must be one of: ${ALLOWED_THEMES.join(', ')}.`, {
            statusCode: 400,
            code: 'INVALID_THEME',
          });
        }
        updates.theme = theme;
      }

      if (aiPersonality !== undefined) {
        if (!ALLOWED_PERSONALITIES.includes(aiPersonality)) {
          throw new AiServiceError(
            `aiPersonality must be one of: ${ALLOWED_PERSONALITIES.join(', ')}.`,
            { statusCode: 400, code: 'INVALID_PERSONALITY' }
          );
        }
        updates.ai_personality = aiPersonality;
      }

      if (responseLength !== undefined) {
        if (!ALLOWED_RESPONSE_LENGTHS.includes(responseLength)) {
          throw new AiServiceError(
            `responseLength must be one of: ${ALLOWED_RESPONSE_LENGTHS.join(', ')}.`,
            { statusCode: 400, code: 'INVALID_RESPONSE_LENGTH' }
          );
        }
        updates.response_length = responseLength;
      }

      if (preferredLanguage !== undefined) {
        if (!ALLOWED_LANGUAGES.includes(preferredLanguage)) {
          throw new AiServiceError(
            `preferredLanguage must be one of: ${ALLOWED_LANGUAGES.join(', ')}.`,
            { statusCode: 400, code: 'INVALID_LANGUAGE' }
          );
        }
        updates.preferred_language = preferredLanguage;
      }

      if (customInstructions !== undefined) {
        if (typeof customInstructions !== 'string') {
          throw new AiServiceError('customInstructions must be a string.', {
            statusCode: 400,
            code: 'INVALID_CUSTOM_INSTRUCTIONS',
          });
        }
        const trimmed = customInstructions.trim();
        if (trimmed.length > 1500) {
          throw new AiServiceError('customInstructions cannot exceed 1500 characters.', {
            statusCode: 400,
            code: 'CUSTOM_INSTRUCTIONS_TOO_LONG',
          });
        }
        updates.custom_instructions = trimmed;
      }

      if (memoryEnabled !== undefined) {
        if (typeof memoryEnabled !== 'boolean') {
          throw new AiServiceError('memoryEnabled must be a boolean.', {
            statusCode: 400,
            code: 'INVALID_MEMORY_SETTING',
          });
        }
        updates.memory_enabled = memoryEnabled;
      }

      if (voiceEnabled !== undefined) {
        if (typeof voiceEnabled !== 'boolean') {
          throw new AiServiceError('voiceEnabled must be a boolean.', {
            statusCode: 400,
            code: 'INVALID_VOICE_SETTING',
          });
        }
        updates.voice_enabled = voiceEnabled;
      }

      if (Object.keys(updates).length === 0) {
        throw new AiServiceError('Provide at least one setting field to update.', {
          statusCode: 400,
          code: 'NO_SETTINGS_FIELDS',
        });
      }

      const db = getDb(accessToken);
      const { data, error } = await db
        .from('user_settings')
        .upsert(
          {
            user_id: userId,
            ...updates,
          },
          { onConflict: 'user_id' }
        )
        .select(
          'theme, ai_personality, response_length, preferred_language, custom_instructions, memory_enabled, voice_enabled, updated_at'
        )
        .single();

      if (error) {
        throw new AiServiceError('Failed to save user settings.', {
          statusCode: 500,
          code: 'SETTINGS_UPDATE_FAILED',
        });
      }

      return normalizeSettingsRow(data);
    },
  };
}

export const settingsService = createSettingsService();
