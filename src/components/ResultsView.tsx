import { useMemo, useState } from 'react';
import type {
  AnalysisResult,
  ChangeType,
  Finding,
  RiskBand,
  RiskCategory,
  Severity,
} from '../core/types';
import { localizeFinding } from '../i18n/findings';
import type { Locale, TFunction, TranslationKey } from '../i18n';
import type { DemoKind } from './InputWorkbench';

interface ResultsViewProps {
  result: AnalysisResult;
  locale: Locale;
  reportMarkdown: string;
  t: TFunction;
  onBack: () => void;
  onReanalyze: () => void;
  onToast: (message: string, tone: 'success' | 'error' | 'info') => void;
  demoKind: DemoKind;
}

const severityOrder: Record<Severity, number> = {
  Critical: 5,
  High: 4,
  Medium: 3,
  Low: 2,
  Info: 1,
};

const severities: Severity[] = ['Critical', 'High', 'Medium', 'Low', 'Info'];
const categories: RiskCategory[] = [
  'credentials',
  'dangerous-commands',
  'ci',
  'infrastructure',
  'database',
  'auth',
  'dependencies',
  'tests',
  'maintainability',
];

const severityKey: Record<Severity, TranslationKey> = {
  Critical: 'severity.Critical',
  High: 'severity.High',
  Medium: 'severity.Medium',
  Low: 'severity.Low',
  Info: 'severity.Info',
};

const bandKey: Record<RiskBand, TranslationKey> = {
  Low: 'band.Low',
  Moderate: 'band.Moderate',
  High: 'band.High',
  'Critical attention': 'band.Critical attention',
};

const categoryKey: Record<RiskCategory, TranslationKey> = {
  credentials: 'category.credentials',
  'dangerous-commands': 'category.dangerous-commands',
  ci: 'category.ci',
  infrastructure: 'category.infrastructure',
  database: 'category.database',
  auth: 'category.auth',
  dependencies: 'category.dependencies',
  tests: 'category.tests',
  maintainability: 'category.maintainability',
};

const changeTypeKey: Record<ChangeType, TranslationKey> = {
  added: 'status.added',
  deleted: 'status.deleted',
  modified: 'status.modified',
  renamed: 'status.renamed',
  binary: 'status.binary',
};

function findingKey(finding: Finding, index: number) {
  return `${finding.ruleId}:${finding.file}:${finding.line ?? 'file'}:${index}`;
}

function getFileExtension(path: string) {
  const name = path.split('/').pop() ?? path;
  if (!name.includes('.')) return 'other';
  return name.split('.').pop()?.toLowerCase() || 'other';
}

function highestSeverity(findings: Finding[]) {
  return findings.reduce<Severity | null>((highest, finding) => {
    if (!highest || severityOrder[finding.severity] > severityOrder[highest])
      return finding.severity;
    return highest;
  }, null);
}

export function ResultsView({
  result,
  locale,
  reportMarkdown,
  t,
  onBack,
  onReanalyze,
  onToast,
  demoKind,
}: ResultsViewProps) {
  const [severityFilter, setSeverityFilter] = useState<Severity | 'all'>('all');
  const [fileFilter, setFileFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState<RiskCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(result.findings.slice(0, 3).map(findingKey)),
  );

  const indexedFindings = useMemo(
    () =>
      result.findings.map((finding, index) => ({
        finding,
        index,
        key: findingKey(finding, index),
      })),
    [result.findings],
  );

  const filteredFindings = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return indexedFindings
      .filter(({ finding }) => severityFilter === 'all' || finding.severity === severityFilter)
      .filter(({ finding }) => fileFilter === 'all' || finding.file === fileFilter)
      .filter(({ finding }) => categoryFilter === 'all' || finding.category === categoryFilter)
      .filter(({ finding }) => {
        if (!normalizedQuery) return true;
        const copy = localizeFinding(finding, locale);
        return [finding.file, finding.evidence, copy.title, copy.explanation]
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery);
      })
      .sort((a, b) => severityOrder[b.finding.severity] - severityOrder[a.finding.severity]);
  }, [categoryFilter, fileFilter, indexedFindings, locale, query, severityFilter]);

  const severityCounts = useMemo(
    () =>
      Object.fromEntries(
        severities.map((severity) => [
          severity,
          result.findings.filter((finding) => finding.severity === severity).length,
        ]),
      ) as Record<Severity, number>,
    [result.findings],
  );

  const categoryCounts = useMemo(
    () =>
      categories.map((category) => ({
        category,
        count: result.findings.filter((finding) => finding.category === category).length,
      })),
    [result.findings],
  );

  const fileTypeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    result.parsed.files.forEach((file) => {
      const extension = getFileExtension(file.path);
      counts.set(extension, (counts.get(extension) ?? 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [result.parsed.files]);

  const allVisibleExpanded =
    filteredFindings.length > 0 && filteredFindings.every(({ key }) => expanded.has(key));

  const toggleAll = () => {
    setExpanded((current) => {
      const next = new Set(current);
      if (allVisibleExpanded) filteredFindings.forEach(({ key }) => next.delete(key));
      else filteredFindings.forEach(({ key }) => next.add(key));
      return next;
    });
  };

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(reportMarkdown);
      onToast(t('toast.copySuccess'), 'success');
    } catch {
      onToast(t('toast.copyFailure'), 'error');
    }
  };

  const downloadReport = () => {
    const url = URL.createObjectURL(
      new Blob([reportMarkdown], { type: 'text/markdown;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'diffsentry-report.md';
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onToast(t('toast.download'), 'success');
  };

  return (
    <main className="results-page shell" id="main-content">
      <div className="results-heading">
        <div>
          <p className="section-kicker">DiffSentry</p>
          <h1>{t('results.title')}</h1>
        </div>
        <div className="action-group">
          <button className="secondary-button" type="button" onClick={onBack}>
            {t('results.back')}
          </button>
          <button className="primary-button" type="button" onClick={onReanalyze}>
            {t('results.reanalyze')}
          </button>
        </div>
      </div>

      {demoKind === 'risky' ? (
        <div className="demo-banner results-demo">{t('input.demo')}</div>
      ) : null}

      <section className="score-summary" aria-labelledby="score-title">
        <div className={`score-block score-${result.score.band.toLowerCase().replace(' ', '-')}`}>
          <span id="score-title">{t('results.score')}</span>
          <strong>{result.score.score}</strong>
          <span>{t(bandKey[result.score.band])}</span>
        </div>
        <dl className="metrics-grid">
          <div>
            <dt>{t('results.files')}</dt>
            <dd>{result.parsed.files.length}</dd>
          </div>
          <div>
            <dt>{t('results.additions')}</dt>
            <dd className="addition">+{result.parsed.additions}</dd>
          </div>
          <div>
            <dt>{t('results.deletions')}</dt>
            <dd className="deletion">-{result.parsed.deletions}</dd>
          </div>
          <div>
            <dt>{t('results.findings')}</dt>
            <dd>{result.findings.length}</dd>
          </div>
        </dl>
        <div className="severity-totals" aria-label={t('results.severity')}>
          {severities.slice(0, 4).map((severity) => (
            <span key={severity} className={`severity-count severity-${severity.toLowerCase()}`}>
              <strong>{severityCounts[severity]}</strong> {t(severityKey[severity])}
            </span>
          ))}
        </div>
        <p className="score-disclaimer">{t('results.disclaimer')}</p>
      </section>

      <div className="results-layout">
        <aside className="results-sidebar" aria-label={t('results.overview')}>
          <section className="sidebar-section filter-section">
            <h2>{t('results.findings')}</h2>
            <label>
              <span>{t('results.search')}</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('results.searchPlaceholder')}
              />
            </label>
            <label>
              <span>{t('results.severity')}</span>
              <select
                value={severityFilter}
                onChange={(event) => setSeverityFilter(event.target.value as Severity | 'all')}
              >
                <option value="all">{t('results.all')}</option>
                {severities.map((severity) => (
                  <option key={severity} value={severity}>
                    {t(severityKey[severity])} ({severityCounts[severity]})
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t('results.file')}</span>
              <select value={fileFilter} onChange={(event) => setFileFilter(event.target.value)}>
                <option value="all">{t('results.all')}</option>
                {result.parsed.files.map((file) => (
                  <option key={file.path} value={file.path}>
                    {file.path}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t('results.category')}</span>
              <select
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value as RiskCategory | 'all')}
              >
                <option value="all">{t('results.all')}</option>
                {categoryCounts.map(({ category, count }) => (
                  <option key={category} value={category}>
                    {t(categoryKey[category])} ({count})
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section className="sidebar-section distribution-section">
            <h2>{t('results.fileTypes')}</h2>
            <dl>
              {fileTypeCounts.map(([extension, count]) => (
                <div key={extension}>
                  <dt>.{extension}</dt>
                  <dd>{count}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="sidebar-section distribution-section">
            <h2>{t('results.categories')}</h2>
            <dl>
              {categoryCounts
                .filter(({ count }) => count > 0)
                .map(({ category, count }) => (
                  <div key={category}>
                    <dt>{t(categoryKey[category])}</dt>
                    <dd>{count}</dd>
                  </div>
                ))}
            </dl>
          </section>

          <section className="sidebar-section score-ledger">
            <h2>{t('results.scoreLedger')}</h2>
            <ul>
              {result.score.contributions.map((contribution) => (
                <li key={`${contribution.ruleId}:${contribution.file}`}>
                  <span>{contribution.ruleId}</span>
                  <small>{contribution.file}</small>
                  <strong>+{contribution.applied}</strong>
                  {contribution.raw > contribution.applied ? (
                    <em>
                      {t('results.scoreCap')}: {contribution.cap}
                    </em>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        </aside>

        <div className="results-content">
          <section className="findings-section" aria-labelledby="findings-title">
            <div className="section-heading-row">
              <div>
                <h2 id="findings-title">{t('results.findings')}</h2>
                <p>
                  {filteredFindings.length} / {result.findings.length}
                </p>
              </div>
              <button
                className="text-button"
                type="button"
                onClick={toggleAll}
                disabled={!filteredFindings.length}
              >
                {allVisibleExpanded ? t('results.collapse') : t('results.expand')}
              </button>
            </div>

            {filteredFindings.length ? (
              <div className="finding-list">
                {filteredFindings.map(({ finding, key }) => {
                  const copy = localizeFinding(finding, locale);
                  const isOpen = expanded.has(key);
                  return (
                    <article
                      className={`finding severity-border-${finding.severity.toLowerCase()}`}
                      key={key}
                    >
                      <button
                        className="finding-summary"
                        type="button"
                        onClick={() =>
                          setExpanded((current) => {
                            const next = new Set(current);
                            if (next.has(key)) next.delete(key);
                            else next.add(key);
                            return next;
                          })
                        }
                        aria-expanded={isOpen}
                      >
                        <span
                          className={`severity-badge severity-${finding.severity.toLowerCase()}`}
                        >
                          {t(severityKey[finding.severity])}
                        </span>
                        <span className="finding-title-wrap">
                          <strong>{copy.title}</strong>
                          <small>
                            {finding.file} /{' '}
                            {finding.line
                              ? `${t('results.line')} ${finding.line}`
                              : t('results.noLine')}
                          </small>
                        </span>
                        <span className="finding-score">+{finding.scoreContribution}</span>
                        <span className="disclosure" aria-hidden="true">
                          {isOpen ? '−' : '+'}
                        </span>
                      </button>
                      {isOpen ? (
                        <div className="finding-body">
                          <div>
                            <h3>{t('results.evidence')}</h3>
                            <code>{finding.evidence}</code>
                          </div>
                          <div>
                            <h3>{t('results.explanation')}</h3>
                            <p>{copy.explanation}</p>
                          </div>
                          <div>
                            <h3>{t('results.recommendation')}</h3>
                            <p>{copy.recommendation}</p>
                          </div>
                          <span className="rule-id">{finding.ruleId}</span>
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="empty-state">{t('results.noFindings')}</p>
            )}
          </section>

          <section className="files-section" aria-labelledby="files-title">
            <div className="section-heading-row">
              <h2 id="files-title">{t('results.filesChanged')}</h2>
            </div>
            <div className="file-list">
              {result.parsed.files.map((file) => {
                const fileFindings = result.findings.filter(
                  (finding) => finding.file === file.path,
                );
                const highest = highestSeverity(fileFindings);
                return (
                  <article className="file-row" key={file.path} aria-label={file.path}>
                    <div>
                      <span className={`change-badge change-${file.changeType}`}>
                        {t(changeTypeKey[file.changeType])}
                      </span>
                      <strong>{file.path}</strong>
                      {file.changeType === 'renamed' && file.oldPath ? (
                        <small>{file.oldPath}</small>
                      ) : null}
                    </div>
                    <span
                      className="addition"
                      aria-label={`${t('results.additions')}: ${file.additions}`}
                    >
                      +{file.additions}
                    </span>
                    <span
                      className="deletion"
                      aria-label={`${t('results.deletions')}: ${file.deletions}`}
                    >
                      -{file.deletions}
                    </span>
                    <span aria-label={`${t('results.findings')}: ${fileFindings.length}`}>
                      {fileFindings.length}
                    </span>
                    <span
                      aria-label={`${t('results.highest')}: ${
                        highest ? t(severityKey[highest]) : t('results.noRisk')
                      }`}
                    >
                      {highest ? t(severityKey[highest]) : t('results.noRisk')}
                    </span>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="report-section" aria-labelledby="report-title">
            <div className="section-heading-row report-heading">
              <div>
                <h2 id="report-title">{t('report.title')}</h2>
                <p>{t('report.description')}</p>
              </div>
              <div className="action-group">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => void copyReport()}
                >
                  {t('report.copy')}
                </button>
                <button className="primary-button" type="button" onClick={downloadReport}>
                  {t('report.download')}
                </button>
              </div>
            </div>
            <details className="report-preview">
              <summary>{t('report.preview')}</summary>
              <pre>{reportMarkdown}</pre>
            </details>
          </section>
        </div>
      </div>
    </main>
  );
}
