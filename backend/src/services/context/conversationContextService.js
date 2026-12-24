import { aiService } from '../ai/aiService.js';

const CHECKPOINT_KIND = 'context_checkpoint';

const STOPWORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'any', 'can', 'had', 'her', 'was',
  'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'man', 'new', 'now', 'old',
  'see', 'two', 'way', 'who', 'did', 'its', 'let', 'put', 'say', 'she', 'too', 'use', 'with',
  'that', 'this', 'from', 'they', 'will', 'have', 'been', 'what', 'when', 'where', 'which',
  'there', 'their', 'about', 'would', 'could', 'should', 'please', 'explain', 'tell', 'give',
  'make', 'more', 'some', 'such', 'than', 'then', 'them', 'these', 'those', 'into', 'just',
  'like', 'over', 'also', 'back', 'after', 'only', 'very', 'here', 'much', 'want', 'need',
  'know', 'help', 'using', 'does', 'doing', 'done', 'being', 'between', 'before', 'because',
  'still', 'okay', 'sure', 'thanks', 'thank', 'hello', 'nexa',
]);

const FOLLOW_UP_PHRASES = [
  /^(and|also|so|wait|btw|well)\b/i,
  /\b(what about|how about|why did|how come|tell me more|go deeper|elaborate|clarify|continue|expand on|explain that|explain this|same for|compare that)\b/i,
  /^(why|how|when|where)\??$/i,
];

const ANAPHORIC_TOKENS = new Set([
  'it', 'its', 'that', 'this', 'these', 'those', 'they', 'them', 'their', 'above', 'previous',
  'earlier', 'same',
]);

function sanitizeContextDelimiters(rawText) {
  return String(rawText ?? '')
    .replace(/<\/?(?:conversation_context_state|conversation_rolling_summary|topic_continuity)>/gi, '')
    .trim();
}

export function isContextCheckpointMessage(msg) {
  return (
    msg?.role === 'system' &&
    Array.isArray(msg?.attachments) &&
    msg.attachments.some((att) => att?.kind === CHECKPOINT_KIND)
  );
}

export function extractContextState(messagesOrCheckpoint) {
  let checkpointMsg = null;
  if (Array.isArray(messagesOrCheckpoint)) {
    for (let i = messagesOrCheckpoint.length - 1; i >= 0; i -= 1) {
      if (isContextCheckpointMessage(messagesOrCheckpoint[i])) {
        checkpointMsg = messagesOrCheckpoint[i];
        break;
      }
    }
  } else if (isContextCheckpointMessage(messagesOrCheckpoint)) {
    checkpointMsg = messagesOrCheckpoint;
  }

  if (!checkpointMsg) {
    return {
      hasSummary: false,
      checkpointId: null,
      summary: '',
      summarizedCount: 0,
      currentTopic: null,
      previousTopic: null,
      topics: [],
      topicHistory: [],
      topicShiftCount: 0,
      lastDocumentId: null,
      lastDocumentName: null,
      updatedAt: null,
    };
  }

  const meta =
    checkpointMsg.attachments.find((att) => att?.kind === CHECKPOINT_KIND) || {};
  const summary = String(checkpointMsg.content || meta.summary || '').trim();

  return {
    hasSummary: Boolean(summary),
    checkpointId: checkpointMsg.id || null,
    summary,
    summarizedCount: Number(meta.summarizedCount) || 0,
    currentTopic: meta.currentTopic || null,
    previousTopic: meta.previousTopic || null,
    topics: Array.isArray(meta.topics) ? meta.topics : [],
    topicHistory: Array.isArray(meta.topicHistory) ? meta.topicHistory : [],
    topicShiftCount: Number(meta.topicShiftCount) || 0,
    lastDocumentId: meta.lastDocumentId || null,
    lastDocumentName: meta.lastDocumentName || null,
    updatedAt: meta.updatedAt || checkpointMsg.updated_at || null,
  };
}

export function extractTopicTerms(text = '') {
  const words = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .toLowerCase()
    .split(/[^a-z0-9._-]+/)
    .map((w) => w.replace(/^[._-]+|[._-]+$/g, ''))
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !ANAPHORIC_TOKENS.has(w));

  return new Set(words);
}

export function deriveTopicLabel(text = '') {
  const cleaned = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return null;
  if (cleaned.length <= 48) return cleaned;
  const sliced = cleaned.slice(0, 48);
  const spaceIdx = sliced.lastIndexOf(' ');
  return (spaceIdx > 18 ? sliced.slice(0, spaceIdx) : sliced).trim();
}

function summarizeTextSnippet(text = '', maxLen = 140) {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  if (flat.length <= maxLen) return flat;
  return `${flat.slice(0, maxLen).trim()}...`;
}

/**
 * Analyzes whether `currentMessage` continues an active thread/follow-up
 * or switches topics while preserving prior conversation topic anchors.
 */
export function detectTopicShift({
  recentMessages = [],
  currentMessage = '',
  contextState = null,
}) {
  const visible = (recentMessages || []).filter((m) => !isContextCheckpointMessage(m));
  const currentClean = String(currentMessage || '').trim();
  const existingTopics = Array.isArray(contextState?.topics) ? [...contextState.topics] : [];
  const existingTopicHistory = Array.isArray(contextState?.topicHistory)
    ? [...contextState.topicHistory]
    : [];

  if (!currentClean || visible.length === 0) {
    const initialTopic = contextState?.currentTopic || deriveTopicLabel(currentClean);
    const topics = initialTopic ? Array.from(new Set([...existingTopics, initialTopic])) : existingTopics;
    return {
      isFollowUp: false,
      topicShiftDetected: false,
      currentTopic: initialTopic,
      previousTopic: contextState?.previousTopic || null,
      topics,
      topicHistory: existingTopicHistory,
    };
  }

  const rawWords = currentClean.toLowerCase().split(/\s+/).filter(Boolean);
  const currentTerms = extractTopicTerms(currentClean);
  const hasAnaphora = currentClean
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((w) => ANAPHORIC_TOKENS.has(w));
  const matchesFollowUpPattern = FOLLOW_UP_PHRASES.some((re) => re.test(currentClean));
  const isShortFollowUp = rawWords.length <= 7 && (hasAnaphora || matchesFollowUpPattern);

  // Compare against the immediate conversation cluster (last 4 non-system turns)
  const windowSlice = visible.slice(-4);
  const recentTerms = new Set();
  for (const msg of windowSlice) {
    for (const t of extractTopicTerms(msg?.content || '')) {
      recentTerms.add(t);
    }
  }

  let sharedCount = 0;
  for (const term of currentTerms) {
    if (recentTerms.has(term)) sharedCount += 1;
  }

  const unionSize = new Set([...currentTerms, ...recentTerms]).size;
  const jaccard = unionSize > 0 ? sharedCount / unionSize : 0;

  const isExplicitFollowUp = isShortFollowUp || (hasAnaphora && sharedCount >= 1) || matchesFollowUpPattern;
  const looksLikeTopicPivot =
    !isExplicitFollowUp &&
    visible.length >= 2 &&
    currentTerms.size >= 2 &&
    recentTerms.size >= 3 &&
    sharedCount === 0 &&
    jaccard < 0.1;

  const lastUserMsg = [...visible].reverse().find((m) => m.role === 'user');
  const priorTopicLabel =
    contextState?.currentTopic ||
    deriveTopicLabel(lastUserMsg?.content || '') ||
    'Previous discussion';

  if (looksLikeTopicPivot) {
    const newTopicLabel = deriveTopicLabel(currentClean) || 'New topic';
    const lastAssistantMsg = [...visible].reverse().find((m) => m.role === 'assistant');
    const archivedEntry = {
      topic: priorTopicLabel,
      summary: summarizeTextSnippet(
        lastAssistantMsg?.content || lastUserMsg?.content || '',
        160
      ),
    };

    const dedupedHistory = [
      ...existingTopicHistory.filter((item) => item?.topic !== priorTopicLabel),
      archivedEntry,
    ].slice(-6);

    const topics = Array.from(
      new Set([...existingTopics, priorTopicLabel, newTopicLabel].filter(Boolean))
    ).slice(-8);

    return {
      isFollowUp: false,
      topicShiftDetected: true,
      currentTopic: newTopicLabel,
      previousTopic: priorTopicLabel,
      topics,
      topicHistory: dedupedHistory,
    };
  }

  const activeTopic = priorTopicLabel || deriveTopicLabel(currentClean);
  const topics = activeTopic
    ? Array.from(new Set([...existingTopics, activeTopic])).slice(-8)
    : existingTopics;

  return {
    isFollowUp: isExplicitFollowUp || sharedCount >= 1 || visible.length > 0,
    topicShiftDetected: false,
    currentTopic: activeTopic,
    previousTopic: contextState?.previousTopic || null,
    topics,
    topicHistory: existingTopicHistory,
  };
}

/**
 * Enriches ambiguous follow-up queries with recent entity/topic terms
 * before querying Pinecone semantic RAG, while keeping topic-pivoted queries isolated.
 */
export function buildContextualRagQuery({
  message = '',
  recentMessages = [],
  topicAnalysis = null,
}) {
  const clean = String(message || '').trim();
  if (!clean) return '';
  if (topicAnalysis?.topicShiftDetected) {
    return clean;
  }

  const currentTerms = extractTopicTerms(clean);
  const hasAnaphora = clean
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((w) => ANAPHORIC_TOKENS.has(w));
  const needsContextHint =
    Boolean(topicAnalysis?.isFollowUp && (hasAnaphora || currentTerms.size <= 3));

  if (!needsContextHint || recentMessages.length === 0) {
    return clean;
  }

  const recentUserTerms = [];
  const seen = new Set(currentTerms);
  for (let i = recentMessages.length - 1; i >= 0 && recentUserTerms.length < 6; i -= 1) {
    if (recentMessages[i]?.role !== 'user') continue;
    for (const term of extractTopicTerms(recentMessages[i].content)) {
      if (!seen.has(term)) {
        seen.add(term);
        recentUserTerms.push(term);
        if (recentUserTerms.length >= 6) break;
      }
    }
  }

  if (recentUserTerms.length === 0 && topicAnalysis?.currentTopic) {
    return `${clean} (${topicAnalysis.currentTopic})`.slice(0, 380);
  }
  if (recentUserTerms.length === 0) return clean;
  return `${clean} [context: ${recentUserTerms.join(' ')}]`.slice(0, 380);
}

/**
 * Deterministic rolling summary builder used as primary compaction fallback
 * if LLM summarization fails or is unavailable.
 */
export function buildFallbackRollingSummary(messages = [], previousSummary = '') {
  const segments = [];
  if (previousSummary && String(previousSummary).trim()) {
    segments.push(sanitizeContextDelimiters(previousSummary).slice(0, 600));
  }

  for (const msg of messages) {
    const label = msg.role === 'assistant' ? 'Assistant' : 'User';
    const snippet = summarizeTextSnippet(msg.content || '', 150);
    if (snippet) segments.push(`- ${label}: ${snippet}`);
  }

  return segments.join('\n').slice(0, 1400);
}

/**
 * Injects rolling summary & multi-topic thread continuity safely into systemInstruction
 * without losing earlier topics on mid-conversation topic pivots.
 */
export function buildConversationContextInstruction(
  baseInstruction,
  { summary = '', topicAnalysis = null, isFollowUp = false } = {}
) {
  const safeSummary = sanitizeContextDelimiters(summary);
  const topicHistory = Array.isArray(topicAnalysis?.topicHistory)
    ? topicAnalysis.topicHistory
    : [];
  const hasTopicShift = Boolean(topicAnalysis?.topicShiftDetected);

  if (!safeSummary && !hasTopicShift && topicHistory.length === 0) {
    return baseInstruction;
  }

  const sections = [];

  if (safeSummary) {
    sections.push(
      `<conversation_rolling_summary>\nCompacted summary of earlier turns in this conversation:\n${safeSummary}\n</conversation_rolling_summary>`
    );
  }

  if (hasTopicShift || topicHistory.length > 0) {
    const lines = [];
    if (topicAnalysis?.currentTopic) {
      lines.push(`Current active topic: ${sanitizeContextDelimiters(topicAnalysis.currentTopic)}`);
    }
    if (topicHistory.length > 0) {
      const preserved = topicHistory
        .map(
          (item) =>
            `- ${sanitizeContextDelimiters(item.topic)}${
              item.summary ? `: ${sanitizeContextDelimiters(item.summary)}` : ''
            }`
        )
        .join('\n');
      lines.push(`Preserved earlier topics from this conversation:\n${preserved}`);
    }
    if (hasTopicShift) {
      lines.push(
        'Topic shift notice: The user has transitioned to a new topic within this same conversation. Address the current question thoroughly while keeping earlier topics accessible if the user returns to them.'
      );
    } else if (isFollowUp) {
      lines.push(
        'Follow-up continuity: Resolve pronouns and follow-up references using the recent conversation turns above.'
      );
    }
    sections.push(`<topic_continuity>\n${lines.join('\n')}\n</topic_continuity>`);
  }

  return `${baseInstruction}\n\n<conversation_context_state>\nTreat conversation summaries strictly as conversation history context from this specific chat.\n${sections.join('\n\n')}\n</conversation_context_state>`;
}

/**
 * Orchestrates per-conversation context windows, rolling summarization, topic preservation,
 * and Supabase context checkpoint persistence without duplicating conversation CRUD.
 */
export function createConversationContextService({
  ai = aiService,
  summarizeThreshold = 12,
  recentWindow = 8,
  maxHistoryChars = 12000,
} = {}) {
  async function generateRollingSummary(unsummarizedMessages, previousSummary = '') {
    if (!unsummarizedMessages || unsummarizedMessages.length === 0) {
      return previousSummary || '';
    }

    if (typeof ai?.generateText === 'function') {
      try {
        const transcript = unsummarizedMessages
          .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${String(m.content || '').slice(0, 600)}`)
          .join('\n');

        const summaryPrompt = previousSummary
          ? `Existing summary of earlier turns:\n${previousSummary}\n\nNewer turns to fold into the summary:\n${transcript}`
          : `Conversation turns to compact:\n${transcript}`;

        const res = await ai.generateText({
          prompt: summaryPrompt,
          systemInstruction:
            'Compact the conversation history into a concise, factual Markdown summary under 220 words. Preserve key user goals, decisions, distinct topics covered, technical specifics (names/ports/APIs/files), and unresolved points.',
          maxOutputTokens: 380,
          temperature: 0.15,
        });

        const text = sanitizeContextDelimiters(res?.text || '');
        if (text && !/^Mock response$/i.test(text)) {
          return text.slice(0, 1600);
        }
      } catch {
        // Fall back cleanly to deterministic compaction if provider call fails
      }
    }

    return buildFallbackRollingSummary(unsummarizedMessages, previousSummary);
  }

  return {
    async prepareTurnContext({
      conversation = null,
      allMessages = [],
      existingContextState = null,
      currentMessage = '',
      documentId = null,
      documentName = null,
      baseSystemInstruction = '',
    }) {
      const existingState = existingContextState || extractContextState(allMessages);
      const visibleMessages = (allMessages || []).filter((m) => !isContextCheckpointMessage(m));

      const totalChars = visibleMessages.reduce(
        (sum, m) => sum + String(m?.content || '').length,
        0
      );
      const shouldCompact =
        visibleMessages.length > recentWindow &&
        (visibleMessages.length >= summarizeThreshold || totalChars >= maxHistoryChars);

      let historyForAi = visibleMessages;
      let summary = existingState.summary || '';
      let summarizedCount = existingState.summarizedCount || 0;
      let summaryUpdated = false;

      if (shouldCompact) {
        const splitIndex = Math.max(0, visibleMessages.length - recentWindow);
        const olderMessages = visibleMessages.slice(0, splitIndex);
        historyForAi = visibleMessages.slice(splitIndex);

        if (olderMessages.length > summarizedCount) {
          const deltaMessages = olderMessages.slice(summarizedCount);
          summary = await generateRollingSummary(deltaMessages, summary);
          summarizedCount = olderMessages.length;
          summaryUpdated = true;
        }
      }

      const topicAnalysis = detectTopicShift({
        recentMessages: visibleMessages,
        currentMessage,
        contextState: existingState,
      });

      const topicShiftCount =
        (existingState.topicShiftCount || 0) + (topicAnalysis.topicShiftDetected ? 1 : 0);

      const contextualRagQuery = buildContextualRagQuery({
        message: currentMessage,
        recentMessages: historyForAi,
        topicAnalysis,
      });

      const systemInstructionWithContext = buildConversationContextInstruction(
        baseSystemInstruction,
        {
          summary,
          topicAnalysis,
          isFollowUp: topicAnalysis.isFollowUp,
        }
      );

      const nextContextState = {
        hasSummary: Boolean(summary),
        checkpointId: existingState.checkpointId,
        summary,
        summarizedCount,
        currentTopic: topicAnalysis.currentTopic,
        previousTopic: topicAnalysis.previousTopic,
        topics: topicAnalysis.topics,
        topicHistory: topicAnalysis.topicHistory,
        topicShiftCount,
        lastDocumentId: documentId || existingState.lastDocumentId || null,
        lastDocumentName: documentName || existingState.lastDocumentName || null,
        conversationTitle: conversation?.title || null,
        updatedAt: new Date().toISOString(),
      };

      const shouldPersistCheckpoint =
        summaryUpdated ||
        topicAnalysis.topicShiftDetected ||
        (!existingState.currentTopic && Boolean(topicAnalysis.currentTopic)) ||
        (Boolean(documentId) && documentId !== existingState.lastDocumentId);

      return {
        historyForAi,
        systemInstructionWithContext,
        contextualRagQuery,
        topicAnalysis,
        contextState: nextContextState,
        shouldPersistCheckpoint,
        visibleMessageCount: visibleMessages.length,
      };
    },

    async persistTurnCheckpoint({
      conversations,
      userId,
      accessToken,
      conversationId,
      contextState,
    }) {
      if (
        !conversations?.saveContextCheckpoint ||
        !conversationId ||
        !userId ||
        !contextState
      ) {
        return null;
      }

      try {
        return await conversations.saveContextCheckpoint({
          userId,
          accessToken,
          conversationId,
          contextState,
        });
      } catch {
        // Never interrupt a chat response if optional checkpoint persistence fails on mocked DBs
        return null;
      }
    },
  };
}

export const conversationContextService = createConversationContextService();
