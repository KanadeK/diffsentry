import type { Locale, TFunction } from '../i18n';
import { APP_CONFIG } from '../config';

interface HeaderProps {
  locale: Locale;
  theme: 'light' | 'dark';
  t: TFunction;
  onLocaleChange: () => void;
  onThemeChange: () => void;
  onPrivacyOpen: () => void;
  onHome: () => void;
  onHow: () => void;
}

export function Header({
  locale,
  theme,
  t,
  onLocaleChange,
  onThemeChange,
  onPrivacyOpen,
  onHome,
  onHow,
}: HeaderProps) {
  return (
    <header className="site-header">
      <div className="shell header-inner">
        <a className="brand" href="#top" aria-label={t('nav.home')} onClick={onHome}>
          <span className="brand-mark" aria-hidden="true">
            DS
          </span>
          <span>
            <strong>DiffSentry</strong>
            <small>{t('app.tagline')}</small>
          </span>
        </a>
        <nav className="header-nav" aria-label={t('nav.primary')}>
          <a href="#how-it-works" onClick={onHow}>
            {t('nav.how')}
          </a>
          <button className="text-button" type="button" onClick={onPrivacyOpen}>
            {t('nav.privacy')}
          </button>
          {APP_CONFIG.repositoryUrl ? (
            <a href={APP_CONFIG.repositoryUrl} rel="noreferrer" target="_blank">
              {t('nav.repository')}
            </a>
          ) : (
            <span className="disabled-link" title={t('nav.repositoryUnavailable')}>
              {t('nav.repository')}
            </span>
          )}
          <button
            className="utility-button"
            type="button"
            onClick={onLocaleChange}
            aria-label={t('nav.language')}
          >
            {locale === 'en' ? '简体中文' : 'English'}
          </button>
          <button
            className="utility-button theme-button"
            type="button"
            onClick={onThemeChange}
            aria-label={t('nav.theme')}
          >
            <span aria-hidden="true">{theme === 'dark' ? '◐' : '◑'}</span>
            {theme === 'dark' ? t('theme.dark') : t('theme.light')}
          </button>
        </nav>
      </div>
    </header>
  );
}
