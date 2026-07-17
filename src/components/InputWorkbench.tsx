import { useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react';
import { APP_CONFIG } from '../config';
import type { TFunction } from '../i18n';

export type DemoKind = 'risky' | 'safe' | null;

interface InputWorkbenchProps {
  value: string;
  demoKind: DemoKind;
  riskyDiff: string;
  safeDiff: string;
  t: TFunction;
  onChange: (value: string, demoKind?: DemoKind) => void;
  onAnalyze: () => void;
  onError: (message: string) => void;
  error: string;
}

const isSupportedFile = (file: File) => /\.(diff|patch)$/i.test(file.name);

export function InputWorkbench({
  value,
  demoKind,
  riskyDiff,
  safeDiff,
  t,
  onChange,
  onAnalyze,
  onError,
  error,
}: InputWorkbenchProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);

  const readFile = (file: File) => {
    if (!isSupportedFile(file)) {
      onError(t('error.type'));
      return;
    }
    if (file.size > APP_CONFIG.maxDiffBytes) {
      onError(t('error.size'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => onError(t('error.read'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        onError(t('error.read'));
        return;
      }
      onChange(reader.result, null);
    };
    reader.readAsText(file);
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) readFile(file);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files[0];
    if (file) readFile(file);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      onAnalyze();
    }
  };

  return (
    <section className="workbench shell" aria-labelledby="input-title">
      <div className="workbench-heading">
        <div>
          <h2 id="input-title">{t('input.title')}</h2>
          <p>{t('input.description')}</p>
        </div>
        <span className="limit-label">{t('input.size')}</span>
      </div>

      {demoKind === 'risky' ? <div className="demo-banner">{t('input.demo')}</div> : null}
      {error ? (
        <div className="input-error" id="input-error" role="alert">
          {error}
        </div>
      ) : null}

      <div
        className={`drop-zone ${dragActive ? 'is-dragging' : ''}`}
        onDragEnter={(event) => {
          event.preventDefault();
          setDragActive(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) setDragActive(false);
        }}
        onDrop={handleDrop}
      >
        <div className="editor-toolbar">
          <label className="editor-label" htmlFor="diff-input">
            {t('input.label')}
          </label>
          <span>
            {value
              ? `${new Blob([value]).size.toLocaleString()} ${t('input.bytes')}`
              : t('input.drop')}
          </span>
        </div>
        <textarea
          id="diff-input"
          data-testid="diff-input"
          value={value}
          onChange={(event) => onChange(event.target.value, null)}
          onKeyDown={handleKeyDown}
          placeholder={t('input.placeholder')}
          spellCheck={false}
          aria-describedby={error ? 'input-help input-error' : 'input-help'}
          aria-invalid={Boolean(error)}
        />
        <div className="editor-actions">
          <div className="action-group">
            <input
              ref={inputRef}
              hidden
              type="file"
              accept=".diff,.patch,text/x-diff,text/x-patch"
              onChange={handleFileInput}
            />
            <button
              className="secondary-button"
              type="button"
              onClick={() => inputRef.current?.click()}
            >
              {t('input.browse')}
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() => onChange(riskyDiff, 'risky')}
            >
              {t('input.risky')}
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() => onChange(safeDiff, 'safe')}
            >
              {t('input.safe')}
            </button>
            <button
              className="text-button clear-button"
              type="button"
              onClick={() => onChange('', null)}
              disabled={!value}
            >
              {t('input.clear')}
            </button>
          </div>
          <button
            className="primary-button"
            type="button"
            onClick={onAnalyze}
            disabled={!value.trim()}
          >
            {t('input.analyze')}
          </button>
        </div>
      </div>
      <p className="input-help" id="input-help">
        {t('input.shortcut')}
      </p>
    </section>
  );
}
