import {
  AlertCircle,
  ArrowRight,
  Calculator,
  CalendarCheck,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Languages,
  Loader2,
  Mail,
  Printer,
  Search,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MarkdownRenderer } from '../components/chat/MarkdownRenderer';
import { fetchToolsApi, runToolApi } from '../services/toolApi';
import { useAuthStore } from '../store/useAuthStore';
import { useChatStore } from '../store/useChatStore';
import { useUiStore } from '../store/useUiStore';
import { downloadPdfReport } from '../utils/pdfReportExport';

const TOOL_ICON_MAP = {
  Mail,
  FileText,
  Languages,
  HelpCircle,
  CalendarCheck,
  Terminal,
  Calculator,
  FileSpreadsheet,
};

const FALLBACK_TOOLS = [
  {
    id: 'email-writer',
    name: 'Email Writer',
    category: 'Communication',
    icon: 'Mail',
    outputKind: 'markdown',
    description: 'Compose clear, tone-matched emails with subject lines and crisp calls to action.',
    fields: [
      { key: 'recipient', label: 'Recipient / Audience', type: 'text', required: false, placeholder: 'e.g., Engineering Manager' },
      { key: 'purpose', label: 'Email Goal', type: 'text', required: true, placeholder: 'e.g., Follow up on project timeline' },
      { key: 'tone', label: 'Tone', type: 'select', required: false, defaultValue: 'Professional', options: ['Professional', 'Warm', 'Concise', 'Persuasive'] },
      { key: 'keyPoints', label: 'Key Details / Bullet Notes', type: 'textarea', required: false, placeholder: 'Optional context or milestones...' },
    ],
  },
  {
    id: 'text-summarizer',
    name: 'Text Summarizer',
    category: 'Productivity',
    icon: 'FileText',
    outputKind: 'markdown',
    description: 'Distill articles, transcripts, or notes into clear executive takeaways.',
    fields: [
      { key: 'format', label: 'Summary Format', type: 'select', required: false, defaultValue: 'Executive Bullets', options: ['Executive Bullets', 'Key Takeaways & Action Items', 'Brief Paragraph'] },
      { key: 'text', label: 'Source Text to Summarize', type: 'textarea', required: true, placeholder: 'Paste text to summarize...' },
    ],
  },
  {
    id: 'translator',
    name: 'Translator',
    category: 'Language',
    icon: 'Languages',
    outputKind: 'markdown',
    description: 'Translate text accurately into your target language while explaining nuances.',
    fields: [
      { key: 'targetLanguage', label: 'Target Language', type: 'text', required: true, defaultValue: 'Spanish', placeholder: 'e.g., Spanish, French, Hindi' },
      { key: 'sourceLanguage', label: 'Source Language', type: 'text', required: false, defaultValue: 'Auto-detect', placeholder: 'Auto-detect' },
      { key: 'tone', label: 'Register', type: 'select', required: false, defaultValue: 'Natural', options: ['Natural', 'Formal', 'Casual'] },
      { key: 'text', label: 'Text to Translate', type: 'textarea', required: true, placeholder: 'Enter text to translate...' },
    ],
  },
  {
    id: 'quiz-generator',
    name: 'Quiz Generator',
    category: 'Learning',
    icon: 'HelpCircle',
    outputKind: 'markdown',
    description: 'Generate practice quizzes with answer keys and explanations.',
    fields: [
      { key: 'topicOrNotes', label: 'Topic or Study Material', type: 'textarea', required: true, placeholder: 'Enter topic or paste study notes...' },
      { key: 'questionCount', label: 'Question Count', type: 'select', required: false, defaultValue: '5', options: ['3', '5', '8', '10'] },
      { key: 'difficulty', label: 'Difficulty', type: 'select', required: false, defaultValue: 'Intermediate', options: ['Beginner', 'Intermediate', 'Advanced'] },
    ],
  },
  {
    id: 'study-planner',
    name: 'Study Planner',
    category: 'Learning',
    icon: 'CalendarCheck',
    outputKind: 'markdown',
    description: 'Build a realistic day-by-day study roadmap tailored to your hours.',
    fields: [
      { key: 'goal', label: 'Learning Goal', type: 'textarea', required: true, placeholder: 'e.g., Master React hooks and PostgreSQL indexing' },
      { key: 'durationDays', label: 'Duration (Days)', type: 'select', required: false, defaultValue: '7', options: ['3', '5', '7', '14', '30'] },
      { key: 'dailyHours', label: 'Daily Time Budget', type: 'text', required: false, defaultValue: '1-2 hours', placeholder: '1-2 hours' },
      { key: 'currentLevel', label: 'Current Level', type: 'select', required: false, defaultValue: 'Intermediate', options: ['Beginner', 'Intermediate', 'Advanced'] },
    ],
  },
  {
    id: 'code-explainer',
    name: 'Code Explainer',
    category: 'Engineering',
    icon: 'Terminal',
    outputKind: 'markdown',
    description: 'Inspect code line by line, uncover bugs, and review complexity.',
    fields: [
      { key: 'language', label: 'Programming Language', type: 'text', required: false, defaultValue: 'Auto-detect', placeholder: 'e.g., JavaScript, Python' },
      { key: 'focus', label: 'Analysis Focus', type: 'select', required: false, defaultValue: 'Line-by-line & Logic', options: ['Line-by-line & Logic', 'Bugs & Edge Cases', 'Performance & Refactor'] },
      { key: 'code', label: 'Code Snippet', type: 'textarea', required: true, placeholder: 'Paste code here...' },
    ],
  },
  {
    id: 'math-solver',
    name: 'Mathematical Problem Solver',
    category: 'STEM',
    icon: 'Calculator',
    outputKind: 'markdown',
    description: 'Solve equations, calculus, probability, and proofs step by step.',
    fields: [
      { key: 'problem', label: 'Math Problem or Equation', type: 'textarea', required: true, placeholder: 'Enter math problem...' },
      { key: 'showVerification', label: 'Verification Step', type: 'select', required: false, defaultValue: 'Include verification check', options: ['Include verification check', 'Concise derivation only'] },
    ],
  },
  {
    id: 'pdf-report-generator',
    name: 'PDF Report Generator',
    category: 'Documents',
    icon: 'FileSpreadsheet',
    outputKind: 'pdf_report',
    description: 'Generate an executive report and export it directly as a downloadable .pdf file.',
    fields: [
      { key: 'reportTitle', label: 'Report Title', type: 'text', required: true, placeholder: 'e.g., Q4 Architecture Review' },
      { key: 'audience', label: 'Target Audience', type: 'text', required: false, defaultValue: 'Leadership & Stakeholders', placeholder: 'Leadership & Stakeholders' },
      { key: 'sections', label: 'Preferred Sections', type: 'text', required: false, defaultValue: 'Executive Summary, Key Findings, Risks, Recommendations' },
      { key: 'sourceNotes', label: 'Findings & Raw Notes', type: 'textarea', required: true, placeholder: 'Paste notes, metrics, or draft findings...' },
    ],
  },
];

function buildInitialInputs(tool) {
  const obj = {};
  for (const field of tool?.fields || []) {
    obj[field.key] = field.defaultValue ?? '';
  }
  return obj;
}

export function ExploreToolsPage() {
  const navigate = useNavigate();
  const accessToken = useAuthStore((s) => s.session?.access_token);
  const startNewChat = useChatStore((s) => s.startNewChat);
  const setComposerDraft = useUiStore((s) => s.setComposerDraft);

  const [tools, setTools] = useState(FALLBACK_TOOLS);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [filterText, setFilterText] = useState('');
  const [selectedToolId, setSelectedToolId] = useState(FALLBACK_TOOLS[0].id);
  const [inputsByTool, setInputsByTool] = useState(() => ({
    [FALLBACK_TOOLS[0].id]: buildInitialInputs(FALLBACK_TOOLS[0]),
  }));
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    fetchToolsApi({ accessToken })
      .then((data) => {
        if (active && Array.isArray(data.tools) && data.tools.length > 0) {
          setTools(data.tools);
        }
      })
      .catch(() => {
        // Fallback metadata already keeps UI usable if backend is offline
      });
    return () => {
      active = false;
    };
  }, [accessToken]);

  const categories = useMemo(
    () => ['All', ...new Set(tools.map((t) => t.category))],
    [tools]
  );

  const visibleTools = useMemo(() => {
    const query = filterText.trim().toLowerCase();
    return tools.filter((tool) => {
      const matchesCategory =
        selectedCategory === 'All' || tool.category === selectedCategory;
      const matchesQuery =
        !query ||
        tool.name.toLowerCase().includes(query) ||
        tool.description.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }, [tools, selectedCategory, filterText]);

  const activeTool =
    tools.find((t) => t.id === selectedToolId) || tools[0];
  const currentInputs =
    inputsByTool[activeTool.id] || buildInitialInputs(activeTool);

  const handleSelectTool = (tool) => {
    setSelectedToolId(tool.id);
    setRunError('');
    setInputsByTool((prev) =>
      prev[tool.id] ? prev : { ...prev, [tool.id]: buildInitialInputs(tool) }
    );
  };

  const handleFieldChange = (fieldKey, value) => {
    setInputsByTool((prev) => ({
      ...prev,
      [activeTool.id]: {
        ...(prev[activeTool.id] || buildInitialInputs(activeTool)),
        [fieldKey]: value,
      },
    }));
  };

  const handleRunTool = async (e) => {
    e.preventDefault();
    if (!accessToken || running) return;
    setRunning(true);
    setRunError('');
    try {
      const data = await runToolApi({
        accessToken,
        toolId: activeTool.id,
        inputs: currentInputs,
      });
      setResult(data);
    } catch (err) {
      setRunError(err?.message || 'Unable to execute tool right now.');
    } finally {
      setRunning(false);
    }
  };

  const handleCopyOutput = async () => {
    if (!result?.output) return;
    try {
      await navigator.clipboard.writeText(result.output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleContinueInChat = () => {
    if (!result?.output) return;
    startNewChat();
    setComposerDraft(
      `Here is the output generated by ${result.tool?.name || activeTool.name}:\n\n${result.output}\n\nPlease refine or expand on:`
    );
    navigate('/');
  };

  const handleDownloadPdf = () => {
    if (!result?.output) return;
    const title = result.reportMeta?.title || currentInputs.reportTitle || 'Nexa AI Report';
    const audience = result.reportMeta?.audience || currentInputs.audience || '';
    const subtitle = [
      audience ? `Prepared for: ${audience}` : '',
      `Generated: ${new Date().toLocaleDateString()}`,
    ]
      .filter(Boolean)
      .join('  |  ');

    downloadPdfReport({
      title,
      subtitle,
      markdownContent: result.output,
      fileName: result.reportMeta?.suggestedFileName || 'nexa-ai-report.pdf',
    });
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="mx-auto max-w-6xl space-y-6 animate-nexa-fade-up">
        {/* Header */}
        <div className="rounded-2xl border border-violet-500/25 bg-gradient-to-br from-violet-600/10 via-transparent to-blue-600/10 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 px-2.5 py-1 text-[11px] font-medium text-violet-700 dark:text-violet-300">
              <Sparkles className="h-3.5 w-3.5" />
              AI Productivity Suite • 8 Tools
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold text-neutral-900 dark:text-white mb-1">
            Nexa AI Productivity Tools
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-300 max-w-2xl">
            Run specialized Gemini-powered workflows tailored to your saved personality, language, custom instructions, and approved long-term memories.
          </p>
        </div>

        {/* Filter bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-violet-600 text-white shadow-xs'
                    : 'border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#14161e] text-neutral-600 dark:text-neutral-300 hover:border-violet-500/40'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter tools..."
              aria-label="Filter AI tools"
              className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#14161e] pl-8 pr-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:border-violet-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Tools Selector Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {visibleTools.map((tool) => {
            const Icon = TOOL_ICON_MAP[tool.icon] || FileText;
            const isSelected = activeTool.id === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => handleSelectTool(tool)}
                className={`flex flex-col text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-violet-500 bg-violet-500/10 shadow-sm'
                    : 'border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] hover:border-violet-500/50'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-2.5">
                  <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-500/15 to-blue-500/15 border border-violet-500/20 flex items-center justify-center text-violet-600 dark:text-violet-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="rounded-full bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 text-[10px] font-medium text-neutral-600 dark:text-neutral-300">
                    {tool.category}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-neutral-900 dark:text-white mb-1">
                  {tool.name}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                  {tool.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Active Tool Runner & Output */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Input Form */}
          <form
            onSubmit={handleRunTool}
            className="lg:col-span-5 rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-5 space-y-4"
          >
            <div>
              <h3 className="text-base font-semibold text-neutral-900 dark:text-white">
                {activeTool.name}
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {activeTool.description}
              </p>
            </div>

            {runError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                  <span>{runError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRunError('')}
                  aria-label="Dismiss tool error"
                  className="cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="space-y-3">
              {activeTool.fields.map((field) => (
                <div key={field.key} className="space-y-1">
                  <label
                    htmlFor={`tool-field-${field.key}`}
                    className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                  >
                    {field.label}
                    {field.required && <span className="text-violet-500 ml-0.5">*</span>}
                  </label>

                  {field.type === 'select' ? (
                    <select
                      id={`tool-field-${field.key}`}
                      value={currentInputs[field.key] ?? field.defaultValue ?? ''}
                      onChange={(e) => handleFieldChange(field.key, e.target.value)}
                      className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#101219] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 outline-none focus:border-violet-500"
                    >
                      {(field.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'textarea' ? (
                    <textarea
                      id={`tool-field-${field.key}`}
                      rows={4}
                      required={field.required}
                      value={currentInputs[field.key] ?? ''}
                      onChange={(e) => handleFieldChange(field.key, e.target.value)}
                      placeholder={field.placeholder || ''}
                      className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#101219] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 outline-none focus:border-violet-500"
                    />
                  ) : (
                    <input
                      id={`tool-field-${field.key}`}
                      type="text"
                      required={field.required}
                      value={currentInputs[field.key] ?? ''}
                      onChange={(e) => handleFieldChange(field.key, e.target.value)}
                      placeholder={field.placeholder || ''}
                      className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#101219] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 outline-none focus:border-violet-500"
                    />
                  )}
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={running}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-500 px-4 py-2.5 text-xs font-medium text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {running ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Running {activeTool.name}...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Generate Output</span>
                </>
              )}
            </button>
          </form>

          {/* Generated Result Panel */}
          <div className="lg:col-span-7 rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-5 min-h-[320px] flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  Generated Result
                </span>
                {result?.model && (
                  <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300">
                    {result.model}
                  </span>
                )}
              </div>

              {result?.output && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(result.tool?.outputKind === 'pdf_report' ||
                    activeTool.outputKind === 'pdf_report') && (
                    <>
                      <button
                        type="button"
                        onClick={handleDownloadPdf}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-500 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-700 px-2.5 py-1.5 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 hover:border-violet-500/50 cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Print</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={handleCopyOutput}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-neutral-700 px-2.5 py-1.5 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 hover:border-violet-500/50 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleContinueInChat}
                    className="inline-flex items-center gap-1 rounded-lg border border-violet-500/35 bg-violet-500/10 px-2.5 py-1.5 text-[11px] font-medium text-violet-700 dark:text-violet-300 hover:bg-violet-500/15 cursor-pointer"
                  >
                    <span>Continue in Chat</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {running ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 py-12 text-xs text-neutral-500">
                <Loader2 className="h-5 w-5 animate-spin text-violet-500" />
                <span>Generating with Gemini AI...</span>
              </div>
            ) : result?.output ? (
              <div className="pt-4 overflow-x-auto">
                <MarkdownRenderer content={result.output} />
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4 space-y-2">
                <Sparkles className="h-6 w-6 text-violet-400" />
                <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                  Fill in the {activeTool.name} fields and click Generate Output
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md">
                  You can copy the Markdown result, move it into a conversation, or export reports directly as PDF.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
