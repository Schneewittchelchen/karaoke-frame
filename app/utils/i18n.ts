import { EN } from '../../shared/en.mjs'

const saved = localStorage.getItem('lang')
export const uiLang = ref(saved === 'de' || saved === 'en' ? saved : navigator.language.startsWith('de') ? 'de' : 'en')
export function setUiLang(l: string) { uiLang.value = l; localStorage.setItem('lang', l) }
// Schluessel ist der deutsche Text; {0} wird durch den Wert ersetzt
export function t(text: any, value?: any): string {
  const s = uiLang.value === 'en' ? (EN as any)[text] ?? text : text
  return value === undefined ? s : s.replace('{0}', () => String(value))
}
