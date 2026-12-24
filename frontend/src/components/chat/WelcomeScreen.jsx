import { Compass, FileText, Globe, Image, Mic, Sliders } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/useAuthStore';
import { useUiStore } from '../../store/useUiStore';
import { getUserDisplay } from '../../utils/userDisplay';
import { NexaLogo } from '../common/NexaLogo';
import { SuggestedPrompts } from './SuggestedPrompts';

const CAPABILITY_BADGES = [
  { label: 'Web Research', icon: Globe, color: 'text-blue-500' },
  { label: 'PDF RAG', icon: FileText, color: 'text-violet-500' },
  { label: 'Image Vision', icon: Image, color: 'text-blue-500' },
  { label: 'Voice Mode', icon: Mic, color: 'text-violet-500' },
];

const PERSONALITY_GREETINGS = {
  'General Assistant':
    'Ready for questions, planning, writing, coding, research, and document analysis.',
  'Coding Expert':
    'Ready to architect systems, review code, debug edge cases, and write clean production solutions.',
  'Study Tutor':
    'Ready to break tough topics into clear steps, interactive analogies, and practice quizzes.',
  'Professional Writer':
    'Ready to craft crisp emails, reports, executive briefs, and polished communication.',
  'Research Assistant':
    'Ready to synthesize sources, compare evidence, and verify claims cleanly.',
  'Creative Assistant':
    'Ready to brainstorm fresh ideas, stories, product concepts, and original angles.',
};

function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function WelcomeScreen({ onPickPrompt }) {
  const settings = useUiStore((s) => s.settings);
  const user = useAuthStore((s) => s.user);
  const { firstName } = getUserDisplay(user);

  const greeting = getTimeGreeting();
  const modeSummary =
    PERSONALITY_GREETINGS[settings.personality] ||
    PERSONALITY_GREETINGS['General Assistant'];

  return (
    <div className="flex-1 overflow-y-auto px-4 py-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-3xl flex flex-col items-center text-center animate-nexa-fade-up">
        <div className="relative mb-5">
          <div
            className="absolute -inset-4 rounded-full bg-gradient-to-r from-violet-600/20 to-blue-500/20 blur-xl"
            aria-hidden="true"
          />
          <div className="relative">
            <NexaLogo size={84} showWordmark={false} />
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center rounded-full border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#151822] px-3 py-1 text-[11px] font-medium text-neutral-700 dark:text-neutral-200">
            {settings.personality}
          </span>
          <span className="inline-flex items-center rounded-full border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#151822] px-3 py-1 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {settings.responseLength} • {settings.language}
          </span>
          {settings.customInstructions?.trim() && (
            <Link
              to="/settings"
              className="inline-flex items-center gap-1 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[11px] font-medium text-violet-700 dark:text-violet-300 hover:bg-violet-500/15"
            >
              <Sliders className="h-3 w-3" />
              <span>Custom instructions active</span>
            </Link>
          )}
        </div>

        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white mb-2.5">
          {greeting},{' '}
          <span className="text-violet-600 dark:text-violet-400">{firstName}</span>. How can Nexa AI help?
        </h2>
        <p className="max-w-xl text-sm text-neutral-500 dark:text-neutral-400 mb-6 leading-relaxed">
          {modeSummary}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
          {CAPABILITY_BADGES.map(({ label, icon: Icon, color }) => (
            <span
              key={label}
              className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200/80 dark:border-neutral-800 bg-white/80 dark:bg-[#14161e] px-3 py-1 text-xs font-medium text-neutral-700 dark:text-neutral-300"
            >
              <Icon className={`h-3.5 w-3.5 ${color}`} />
              {label}
            </span>
          ))}
          <Link
            to="/tools"
            className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-500/15 transition-colors"
          >
            <Compass className="h-3.5 w-3.5" />
            <span>8 Productivity Tools</span>
          </Link>
        </div>

        <SuggestedPrompts onSelectPrompt={onPickPrompt} />
      </div>
    </div>
  );
}
