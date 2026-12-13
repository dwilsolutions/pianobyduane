import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SettingsState {
  theme: 'dark' | 'light';
  /** How a section is shown on the song page. */
  sectionView: 'score' | 'chords';
  /** Close (voice-led) or root-position right-hand voicings. */
  voicing: 'close' | 'root';
  sustain: boolean;
  /** Base midi note for the computer-keyboard layout (A key). */
  keyboardBase: number;
  set: (patch: Partial<Omit<SettingsState, 'set'>>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({ theme: 'dark', sectionView: 'score', voicing: 'close', sustain: false, keyboardBase: 60, set: (patch) => set(patch) }),
    { name: 'pbd-settings' },
  ),
);
