const DAY_MS = 24 * 60 * 60 * 1000;

function startOfLocalDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function getConversationDateBucket(isoString, now = new Date()) {
  if (!isoString) return 'Older';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return 'Older';

  const todayStart = startOfLocalDay(now);
  const itemDayStart = startOfLocalDay(parsed);
  const diffDays = Math.floor((todayStart - itemDayStart) / DAY_MS);

  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays <= 7) return 'Previous 7 Days';
  if (diffDays <= 30) return 'Previous 30 Days';
  return 'Older';
}

const BUCKET_ORDER = ['Today', 'Yesterday', 'Previous 7 Days', 'Previous 30 Days', 'Older'];

export function groupConversationsByDate(conversations = [], now = new Date()) {
  const buckets = new Map(BUCKET_ORDER.map((label) => [label, []]));

  for (const conv of conversations) {
    const label = getConversationDateBucket(
      conv?.last_message_at || conv?.updated_at || conv?.created_at,
      now
    );
    buckets.get(label).push(conv);
  }

  return BUCKET_ORDER.filter((label) => buckets.get(label).length > 0).map((label) => ({
    label,
    items: buckets.get(label),
  }));
}
