interface ToastProps {
  message: string;
  tone: 'success' | 'error' | 'info';
}

export function Toast({ message, tone }: ToastProps) {
  if (!message) return <div className="sr-only" aria-live="polite" />;
  return (
    <div
      className={`toast toast-${tone}`}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live="polite"
    >
      {message}
    </div>
  );
}
