import { useEffect, useRef } from 'react';
import type { TFunction } from '../i18n';

interface PrivacyDialogProps {
  open: boolean;
  t: TFunction;
  onClose: () => void;
}

export function PrivacyDialog({ open, t, onClose }: PrivacyDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      className="privacy-dialog"
      ref={dialogRef}
      onClose={onClose}
      onCancel={onClose}
      aria-labelledby="privacy-title"
    >
      <div className="dialog-heading">
        <div>
          <p className="section-kicker">DiffSentry</p>
          <h2 id="privacy-title">{t('privacy.title')}</h2>
        </div>
        <button
          className="icon-button"
          type="button"
          onClick={onClose}
          aria-label={t('privacy.close')}
        >
          ×
        </button>
      </div>
      <p>{t('privacy.body')}</p>
      <ul className="privacy-list">
        <li>{t('privacy.noBackend')}</li>
        <li>{t('privacy.noAnalytics')}</li>
        <li>{t('privacy.noStorage')}</li>
        <li>{t('privacy.refresh')}</li>
        <li>{t('privacy.preferences')}</li>
      </ul>
      <button className="primary-button" type="button" onClick={onClose}>
        {t('privacy.close')}
      </button>
    </dialog>
  );
}
