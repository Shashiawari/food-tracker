import type { ReactNode } from 'react';

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 grid h-11 w-11 place-items-center rounded-full bg-accent-700 dark:bg-accent-600">
            <span className="h-5 w-5 rounded-full border-[3px] border-white" />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="muted mt-1 text-sm">{subtitle}</p>}
        </div>
        <div className="card">{children}</div>
        {footer && <div className="muted mt-5 text-center text-sm">{footer}</div>}
        <p className="muted mt-8 text-center text-xs">Made by Shashi Awari</p>
      </div>
    </div>
  );
}

export function Notice({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`mb-4 rounded-xl p-3 text-sm ${
        tone === 'error'
          ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'
          : 'bg-accent-50 text-accent-700 dark:bg-accent-700/20 dark:text-accent-500'
      }`}
    >
      {children}
    </div>
  );
}
