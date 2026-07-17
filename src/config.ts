const configuredRepositoryUrl = import.meta.env.VITE_REPOSITORY_URL as string | undefined;

export const APP_CONFIG = {
  name: 'DiffSentry',
  version: '0.1.0',
  repositoryUrl: configuredRepositoryUrl?.trim() || '',
  maxDiffBytes: 5 * 1024 * 1024,
} as const;
