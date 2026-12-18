// The reader's Live/Sample choice and "Viewing as" persona, kept in the browser.
import type { Persona } from '@/lib/types';
export type Mode = 'live' | 'sample';
const KEY = 'cfo-intelligence-mode';
const PKEY = 'cfo-intelligence-persona';

export function preferSample(): boolean {
  return typeof window !== 'undefined' && window.localStorage.getItem(KEY) === 'sample';
}
export function setPreferredMode(mode: Mode) {
  window.localStorage.setItem(KEY, mode);
}
export function getPersona(): Persona {
  return typeof window !== 'undefined' && window.localStorage.getItem(PKEY) === 'uk' ? 'uk' : 'cfo';
}
export function setPersona(p: Persona) {
  window.localStorage.setItem(PKEY, p);
}
