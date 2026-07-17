import { useEffect, useMemo, useState } from 'react';
import { Header } from './components/Header';
import { InputWorkbench, type DemoKind } from './components/InputWorkbench';
import { PrivacyDialog } from './components/PrivacyDialog';
import { ResultsView } from './components/ResultsView';
import { Toast } from './components/Toast';
import { APP_CONFIG } from './config';
import { analyzeDiff } from './core/analyzer';
import { parseUnifiedDiff } from './core/diff-parser';
import { generateMarkdownReport } from './core/report';
import { calculateScore } from './core/scoring';
import type { AnalysisResult } from './core/types';
import { riskyDiff, safeDiff } from './fixtures';
import { createTranslator, detectLocale, type Locale } from './i18n';

type Theme = 'light' | 'dark';
type ToastTone = 'success' | 'error' | 'info';

const LANGUAGE_KEY = 'diffsentry.language';
const THEME_KEY = 'diffsentry.theme';

function initialLocale(): Locale {
  const stored = localStorage.getItem(LANGUAGE_KEY);
  if (stored === 'en' || stored === 'zh-CN') return stored;
  return detectLocale();
}

function initialTheme(): Theme {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function scrollToTop() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
}

export default function App() {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [diff, setDiff] = useState('');
  const [demoKind, setDemoKind] = useState<DemoKind>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [inputError, setInputError] = useState('');
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: ToastTone }>({
    message: '',
    tone: 'info',
  });

  const t = useMemo(() => createTranslator(locale), [locale]);
  const reportMarkdown = useMemo(
    () => (result ? generateMarkdownReport(result, { locale }) : ''),
    [locale, result],
  );

  useEffect(() => {
    document.documentElement.lang = locale;
    localStorage.setItem(LANGUAGE_KEY, locale);
  }, [locale]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    document.title = result
      ? `${t('results.title')} | DiffSentry`
      : `DiffSentry | ${t('app.tagline')}`;
  }, [result, t]);

  useEffect(() => {
    if (!toast.message) return;
    const timer = window.setTimeout(() => setToast({ message: '', tone: 'info' }), 4200);
    return () => window.clearTimeout(timer);
  }, [toast.message]);

  const updateDiff = (value: string, nextDemoKind: DemoKind = null) => {
    setDiff(value);
    setDemoKind(nextDemoKind);
    setInputError('');
  };

  const analyze = () => {
    if (!diff.trim()) {
      setInputError(t('error.empty'));
      return;
    }
    if (new Blob([diff]).size > APP_CONFIG.maxDiffBytes) {
      setInputError(t('error.size'));
      return;
    }
    try {
      const parsed = parseUnifiedDiff(diff);
      const findings = analyzeDiff(parsed);
      const score = calculateScore(findings);
      setResult({ parsed, findings, score });
      setInputError('');
      scrollToTop();
    } catch {
      setInputError(t('error.invalid'));
    }
  };

  const notify = (message: string, tone: ToastTone) => setToast({ message, tone });

  const navigateHome = () => {
    setResult(null);
    window.setTimeout(scrollToTop, 0);
  };

  const navigateHow = () => {
    if (!result) return;
    setResult(null);
    window.setTimeout(() => {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById('how-it-works')?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
      });
    }, 0);
  };

  return (
    <>
      <a className="skip-link" href="#main-content">
        {t('skip.content')}
      </a>
      <div id="top" />
      <Header
        locale={locale}
        theme={theme}
        t={t}
        onLocaleChange={() => setLocale((current) => (current === 'en' ? 'zh-CN' : 'en'))}
        onThemeChange={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
        onPrivacyOpen={() => setPrivacyOpen(true)}
        onHome={navigateHome}
        onHow={navigateHow}
      />

      {result ? (
        <ResultsView
          result={result}
          locale={locale}
          reportMarkdown={reportMarkdown}
          t={t}
          demoKind={demoKind}
          onBack={navigateHome}
          onReanalyze={analyze}
          onToast={notify}
        />
      ) : (
        <main id="main-content">
          <section className="hero shell">
            <div className="hero-copy">
              <p className="section-kicker">{t('hero.kicker')}</p>
              <h1>{t('hero.title')}</h1>
              <p className="hero-subtitle">{t('hero.subtitle')}</p>
              <span className="privacy-tag">{t('hero.privacy')}</span>
            </div>
            <div className="privacy-promise">
              <span className="promise-mark" aria-hidden="true">
                {t('hero.localMark')}
              </span>
              <strong>{t('privacy.short')}</strong>
              <button className="text-button" type="button" onClick={() => setPrivacyOpen(true)}>
                {t('nav.privacy')}
              </button>
            </div>
          </section>

          <InputWorkbench
            value={diff}
            demoKind={demoKind}
            riskyDiff={riskyDiff}
            safeDiff={safeDiff}
            t={t}
            onChange={updateDiff}
            onAnalyze={analyze}
            error={inputError}
            onError={(message) => {
              setInputError(message);
              notify(message, 'error');
            }}
          />

          <section className="features shell" aria-label={t('features.label')}>
            <article className="feature-primary">
              <span className="feature-index" aria-hidden="true">
                {t('features.rulesMark')}
              </span>
              <div>
                <h2>{t('features.rules.title')}</h2>
                <p>{t('features.rules.body')}</p>
              </div>
            </article>
            <article>
              <h2>{t('features.checklist.title')}</h2>
              <p>{t('features.checklist.body')}</p>
            </article>
            <article>
              <h2>{t('features.private.title')}</h2>
              <p>{t('features.private.body')}</p>
            </article>
          </section>

          <section className="how-section" id="how-it-works">
            <div className="shell">
              <div className="how-heading">
                <h2>{t('how.title')}</h2>
                <p>{t('how.body')}</p>
              </div>
              <div className="process-grid" aria-hidden="true">
                <span>{t('how.parse')}</span>
                <span>{t('how.analyze')}</span>
                <span>{t('how.review')}</span>
              </div>
            </div>
          </section>
        </main>
      )}

      <footer className="site-footer">
        <div className="shell footer-inner">
          <div>
            <strong>DiffSentry</strong>
            <span>{APP_CONFIG.version}</span>
          </div>
          <nav aria-label={t('footer.navigation')}>
            <span>{t('footer.license')}</span>
            <button className="text-button" type="button" onClick={() => setPrivacyOpen(true)}>
              {t('footer.privacy')}
            </button>
            {APP_CONFIG.repositoryUrl ? (
              <a href={APP_CONFIG.repositoryUrl} rel="noreferrer" target="_blank">
                {t('footer.repository')}
              </a>
            ) : (
              <span title={t('nav.repositoryUnavailable')}>{t('footer.repository')}</span>
            )}
          </nav>
        </div>
      </footer>

      <PrivacyDialog open={privacyOpen} t={t} onClose={() => setPrivacyOpen(false)} />
      <Toast message={toast.message} tone={toast.tone} />
    </>
  );
}
