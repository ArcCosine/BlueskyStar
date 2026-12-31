import { useEffect, useRef, useState } from 'react';
import { Check, Moon, Share2, Sun } from 'lucide-react';

const THEME_STORAGE_KEY = 'bskystar-theme';

function applyThemeClass(dark: boolean): void {
  document.documentElement.classList.toggle('dark', dark);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', dark ? '#020617' : '#ffffff');
  }
}

async function copyUrlFallback(url: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = url;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function Header() {
  const baseUrl = import.meta.env.BASE_URL;
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false
  );
  const [shareFeedback, setShareFeedback] = useState<'idle' | 'copied'>('idle');
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      try {
        const saved = localStorage.getItem(THEME_STORAGE_KEY);
        if (saved === 'dark' || saved === 'light') return;
      } catch {
        // ignore storage errors
      }
      setIsDark(e.matches);
      applyThemeClass(e.matches);
    };
    mql.addEventListener('change', handleChange);
    return () => {
      mql.removeEventListener('change', handleChange);
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    applyThemeClass(nextDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  };

  const handleShare = async () => {
    const shareData = {
      title: document.title || 'BskyStar — 日本語圏 Bluesky 人気ポストランキング',
      text: '日本語圏の Bluesky 人気ポストをいいね数順で毎日集計｜BskyStar',
      url: window.location.href,
    };

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // If native share fails (e.g., unsupported context), fall back to copying URL
      }
    }

    const copied = await copyUrlFallback(shareData.url);
    if (copied) {
      setShareFeedback('copied');
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      feedbackTimerRef.current = window.setTimeout(() => {
        setShareFeedback('idle');
      }, 2000);
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm transition-colors dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <a
          href={baseUrl}
          className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleShare()}
            aria-label={shareFeedback === 'copied' ? 'URLをコピーしました' : 'このページをシェア'}
            title={shareFeedback === 'copied' ? 'URLをコピーしました' : 'このページをシェア'}
            className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            {shareFeedback === 'copied' ? (
              <>
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span className="text-emerald-700 dark:text-emerald-300">コピー済み</span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">シェア</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'ライトモードに切り替え' : 'ダークモードに切り替え'}
            aria-pressed={isDark}
            title={isDark ? 'ライトモードに切り替え' : 'ダークモードに切り替え'}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-amber-300 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-amber-200"
          >
            {isDark ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
