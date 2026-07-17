import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';

describe('DiffSentry app', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('renders the local-first home workbench', () => {
    render(<App />);
    expect(
      screen.getByRole('heading', { name: 'Know what changed. Review what matters.' }),
    ).toBeVisible();
    expect(screen.getByText('Your code never leaves this browser.')).toBeVisible();
    expect(screen.getByTestId('diff-input')).toBeVisible();
  });

  it('loads and analyzes the synthetic risky example', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Load risky example' }));
    expect(screen.getByText(/Synthetic demo/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Analyze diff' }));
    expect(await screen.findByRole('heading', { name: 'Review analysis' })).toBeVisible();
    expect(screen.getByText('Risk score')).toBeVisible();
  });

  it('reports an invalid diff without leaving the input', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByTestId('diff-input'), 'not a diff');
    await user.click(screen.getByRole('button', { name: 'Analyze diff' }));
    expect(screen.getByRole('alert')).toHaveTextContent('This may not be a valid unified diff');
  });

  it('rejects pasted content above the 5 MB limit', async () => {
    const user = userEvent.setup();
    render(<App />);
    fireEvent.change(screen.getByTestId('diff-input'), {
      target: { value: 'x'.repeat(5 * 1024 * 1024 + 1) },
    });
    await user.click(screen.getByRole('button', { name: 'Analyze diff' }));
    expect(screen.getByRole('alert')).toHaveTextContent('larger than the 5 MB limit');
  });

  it('switches language and stores only the preference', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Switch language' }));
    expect(
      screen.getByRole('heading', { name: '看清改了什么。聚焦真正重要的审查。' }),
    ).toBeVisible();
    await waitFor(() => expect(localStorage.getItem('diffsentry.language')).toBe('zh-CN'));
    expect(Object.keys(localStorage)).toEqual(['diffsentry.language', 'diffsentry.theme']);
  });
});
