export const SUGGESTED_PROMPTS = [
  {
    id: 'prompt-code',
    category: 'Coding',
    icon: 'Code2',
    title: 'Optimize a React hook',
    description: 'Spot unnecessary re-renders and refactor with clean patterns.',
    prompt:
      'Review a React useEffect hook and suggest cleaner ways to avoid stale closures and unnecessary re-renders.',
  },
  {
    id: 'prompt-research',
    category: 'Research',
    icon: 'Globe',
    title: 'Compare RAG chunking strategies',
    description: 'Break down token size, overlap, and metadata preservation.',
    prompt:
      'Compare fixed-size vs. semantic chunking for PDF Retrieval-Augmented Generation with Pinecone.',
  },
  {
    id: 'prompt-write',
    category: 'Writing',
    icon: 'PenLine',
    title: 'Draft a concise project update',
    description: 'Turn rough bullet notes into a clear stakeholder email.',
    prompt:
      'Turn these milestone notes into a polished, concise weekly progress email for my team.',
  },
  {
    id: 'prompt-study',
    category: 'Study',
    icon: 'GraduationCap',
    title: 'Create a 5-question quiz',
    description: 'Test understanding with step-by-step explanations.',
    prompt:
      'Create a 5-question practice quiz on PostgreSQL Row Level Security with detailed answers.',
  },
];

export const AI_PERSONALITIES = [
  'General Assistant',
  'Coding Expert',
  'Study Tutor',
  'Professional Writer',
  'Research Assistant',
  'Creative Assistant',
];
