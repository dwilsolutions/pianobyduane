import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SettingsState {
  theme: 'dark' | 'light';
  sustain: boolean;
  /** Base midi note for the computer-keyboard layout (A key). */
  keyboardBase: number;
  set: (patch: Partial<Omit<SettingsState, 'set'>>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({ theme: 'dark', sustain: false, keyboardBase: 60, set: (patch) => set(patch) }),
    { name: 'pbd-settings' },
  ),
);
