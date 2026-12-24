/**
 * Brand logo for Nexa AI backed by the transparent mascot & ribbon emblem (`/nexa-logo-mark.png`),
 * paired with theme-adaptive wordmark styling matching the Nexa AI brand palette.
 */
export function NexaLogo({
  size = 32,
  showWordmark = true,
  subtitle = null,
  bare = size >= 56,
}) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={
          bare
            ? 'relative flex items-center justify-center shrink-0'
            : 'relative flex items-center justify-center rounded-xl bg-white/95 dark:bg-[#191d2b] ring-1 ring-violet-500/20 shadow-md shadow-violet-600/15 p-0.5 shrink-0'
        }
        style={{ width: size, height: size }}
      >
        <img
          src="/nexa-logo-mark.png"
          alt={showWordmark ? '' : 'Nexa AI logo'}
          aria-hidden={showWordmark ? 'true' : undefined}
          draggable="false"
          className={`h-full w-full object-contain ${
            bare ? 'drop-shadow-[0_6px_18px_rgba(124,58,237,0.28)]' : ''
          }`}
        />
      </div>
      {showWordmark && (
        <div className="flex flex-col leading-tight">
          <span className="text-base font-bold tracking-tight text-neutral-900 dark:text-neutral-50">
            Nexa{' '}
            <span className="bg-gradient-to-r from-violet-600 via-blue-500 to-cyan-500 bg-clip-text text-transparent">
              AI
            </span>
          </span>
          {subtitle && (
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
