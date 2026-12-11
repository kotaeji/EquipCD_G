// Title-bar language switch, as in Software Genome: 「한/EN」 with the current one in bold.
import { useLang } from './i18n';

export function LangButton() {
  const { lang, setLang } = useLang();
  const next = lang === 'en' ? 'ko' : 'en';
  const label = lang === 'en' ? 'Language: English — switch to Korean' : '언어: 한국어 — 누르면 English';
  return (
    <button type="button" className="lang-button" data-lang={lang} aria-label={label} title={label} onClick={() => setLang(next)}>
      <b className={lang === 'ko' ? 'on' : ''}>한</b>/<b className={lang === 'en' ? 'on' : ''}>EN</b>
    </button>
  );
}
