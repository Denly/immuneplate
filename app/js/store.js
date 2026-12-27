// ImmunePlate — local-first persistence. Nothing is sent to any server.
// Synthetic personas are regenerated deterministically; user edits and the
// personal journal are stored in localStorage under a versioned key.
import { generatePersonas, blankPersona } from './synthetic.js';

const KEY = 'immuneplate.v1';
const PREFS = 'immuneplate.prefs.v1';

export function loadState() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { saved = null; }
  const today = new Date();
  if (saved && saved.personas && saved.generatedOn === new Date().toDateString()) return saved;
  // Regenerate synthetic journeys so they always end "today"; keep the personal journal.
  const personas = generatePersonas(today);
  const mine = saved?.personas?.find(p => p.id === 'me') || blankPersona(today);
  const state = { generatedOn: today.toDateString(), personas: [...personas, mine], activeId: saved?.activeId || 'maya' };
  saveState(state);
  return state;
}

export function saveState(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { console.warn('Storage failed', e); return false; }
}

export function resetDemo() {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  const mine = saved?.personas?.find(p => p.id === 'me');
  localStorage.removeItem(KEY);
  const s = loadState();
  if (mine) { s.personas = s.personas.map(p => (p.id === 'me' ? mine : p)); saveState(s); }
  return s;
}

export function wipeAll() { localStorage.removeItem(KEY); localStorage.removeItem(PREFS); }

export function loadPrefs() {
  try { return { largeText: false, highContrast: false, reduceMotion: false, ...JSON.parse(localStorage.getItem(PREFS) || '{}') }; } catch { return { largeText: false, highContrast: false, reduceMotion: false }; }
}
export function savePrefs(p) { localStorage.setItem(PREFS, JSON.stringify(p)); }
