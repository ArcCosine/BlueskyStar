export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center px-4 py-3.5 sm:px-6">
        <a
          href={import.meta.env.BASE_URL}
          className="font-display-num shrink-0 whitespace-nowrap text-xl font-bold tracking-tight text-slate-900"
        >
          BskyStar
        </a>
      </div>
    </header>
  );
}
