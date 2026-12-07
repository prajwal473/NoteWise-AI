import { AlertCircle, X } from 'lucide-react';

interface ErrorBannerProps {
  title?: string;
  message: string;
  onDismiss?: () => void;
}

export function ErrorBanner({ title = 'Something went wrong', message, onDismiss }: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-rose-900">{title}</p>
        <p className="mt-0.5 text-rose-800">{message}</p>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="rounded-md p-1 text-rose-600 transition hover:bg-rose-100"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
