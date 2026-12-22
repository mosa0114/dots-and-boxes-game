import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    // Auto-recover once on stale lazy chunk after a fresh deployment
    if (/ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed/i.test(error.message)) {
      const reloadedKey = 'dots_chunk_reloaded';
      if (!sessionStorage.getItem(reloadedKey)) {
        sessionStorage.setItem(reloadedKey, '1');
        window.location.reload();
      }
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-dvh flex flex-col items-center justify-center bg-slate-100 p-6 text-center text-slate-900"
        >
          <div className="max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-lg space-y-4">
            <div className="text-4xl">🔄</div>
            <h1 className="text-lg font-extrabold">حدث تحديث جديد للتطبيق</h1>
            <p className="text-xs font-semibold text-slate-600 leading-relaxed">
              اضغط الزر أدناه لإعادة تحميل الصفحة وتطبيق آخر الإصلاحات فوراً.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-extrabold text-white shadow hover:bg-blue-700 cursor-pointer"
            >
              تحديث الصفحة / Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
