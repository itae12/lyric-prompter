import type { SongLang } from './store';

const SCRIPTS: Record<SongLang, RegExp> = {
  'ko-KR': /\p{Script=Hangul}/u,
  'ja-JP': /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,
  'en-US': /\p{Script=Latin}/u,
  'it-IT': /\p{Script=Latin}/u,
  'de-DE': /\p{Script=Latin}/u,
  'fr-FR': /\p{Script=Latin}/u,
  'es-ES': /\p{Script=Latin}/u,
};

/** 가사에 그 언어의 글자가 하나도 없으면 false. 이때 음성 인식은 아무 글자도 내지 않는다. */
export function langFitsLyrics(lang: SongLang, lyrics: string): boolean {
  return !/\p{L}/u.test(lyrics) || SCRIPTS[lang].test(lyrics);
}
