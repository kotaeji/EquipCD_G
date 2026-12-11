// The title bar has one theme button that moves system → light → dark → system.
// Tests that want a given theme press it until the button reports that mode.
import { act } from 'react';

export async function pickTheme(root: ParentNode, mode: 'light' | 'dark' | 'system'): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    const button = root.querySelector<HTMLButtonElement>('[data-theme-cycle]');
    if (!button) throw new Error('theme button missing');
    if (button.getAttribute('data-theme-cycle') === mode) return;
    await act(async () => { button.click(); });
  }
  if (root.querySelector('[data-theme-cycle]')?.getAttribute('data-theme-cycle') !== mode) throw new Error(`theme did not reach ${mode}`);
}
