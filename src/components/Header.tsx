export function Header() {
  const baseUrl = import.meta.env.BASE_URL;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center px-4 py-3.5 sm:px-6">
        <a
          href={baseUrl}
          className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap text-xl font-bold tracking-tight text-slate-900"
        >
          <img
            src={`${baseUrl}favicon-192x192.png`}
            alt=""
            width={28}
            height={28}
            aria-hidden="true"
            className="h-7 w-7 shrink-0"
          />
          <span className="font-display-num">BskyStar</span>
        </a>
      </div>
    </header>
  );
}
