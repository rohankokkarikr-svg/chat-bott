import { ArrowUpRight, Code2, Globe, GraduationCap, PenLine } from 'lucide-react';
import { SUGGESTED_PROMPTS } from '../../constants/workspacePresets';

const ICON_MAP = {
  Code2,
  Globe,
  PenLine,
  GraduationCap,
};

export function SuggestedPrompts({ onSelectPrompt }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-3xl">
      {SUGGESTED_PROMPTS.map((item) => {
        const Icon = ICON_MAP[item.icon] || Code2;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectPrompt(item.prompt)}
            className="group text-left rounded-2xl border border-neutral-200/90 dark:border-neutral-800/90 bg-white dark:bg-[#14161e] p-4 hover:border-violet-500/50 hover:shadow-md hover:shadow-violet-600/5 transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-violet-500/10 px-2 py-1 text-[11px] font-medium text-violet-700 dark:text-violet-300">
                <Icon className="h-3.5 w-3.5" />
                {item.category}
              </span>
              <ArrowUpRight className="h-4 w-4 text-neutral-400 group-hover:text-violet-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </div>
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 mb-1">
              {item.title}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              {item.description}
            </p>
          </button>
        );
      })}
    </div>
  );
}
