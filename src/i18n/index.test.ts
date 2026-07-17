import { describe, expect, it } from 'vitest';
import { dictionaries, translationKeys } from './index';

describe('translations', () => {
  it('has the same complete set of English and Chinese keys', () => {
    expect(Object.keys(dictionaries.en).sort()).toEqual(Object.keys(dictionaries['zh-CN']).sort());
    expect(translationKeys.length).toBeGreaterThan(100);
  });

  it('does not ship blank translations', () => {
    for (const key of translationKeys) {
      expect(dictionaries.en[key].trim(), `${key} is blank in English`).not.toBe('');
      expect(dictionaries['zh-CN'][key].trim(), `${key} is blank in Chinese`).not.toBe('');
    }
  });
});
