/** Kural katmanının ortak metin araçları. `\b` Türkçe harflerde çalışmadığı için sınırlar Unicode ile kurulur. */

const START = '(?<![\\p{L}\\p{N}])';
const END = '(?![\\p{L}\\p{N}])';

export const word = (pattern: string, flags = 'u') => new RegExp(`${START}(?:${pattern})${END}`, flags);
/** Cümlenin sonundaki fiil/ifade. */
export const ending = (pattern: string) => new RegExp(`${START}(?:${pattern})$`, 'u');

export interface Utterance {
  /** Kullanıcının yazımı (NFC, tek tip kesme işareti). */
  original: string;
  /** Türkçe küçük harf; `original` ile aynı uzunlukta, dizinler birebir. */
  lower: string;
}

export function utterance(text: string): Utterance {
  const original = text
    .normalize('NFC')
    .replace(/[’‘´`]/g, "'")
    .trim()
    .replace(/(?:[\s,]+lütfen)?[\s.!?]*$/iu, '')
    .replace(/^lütfen[\s,]+/iu, '');
  return { original, lower: original.toLocaleLowerCase('tr') };
}

export function slice({ original, lower }: Utterance, start: number, end = original.length): Utterance {
  return { original: original.slice(start, end), lower: lower.slice(start, end) };
}

export const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase('tr') + text.slice(1);

export const clip = (text: string, max: number) => text.slice(0, max).trim();

/** Eşleşen bütün parçaları iki görünümden de çıkarır. */
export function remove(input: Utterance, pattern: RegExp): Utterance {
  const global = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
  let { original, lower } = input;
  for (const match of [...lower.matchAll(global)].reverse()) {
    original = `${original.slice(0, match.index)} ${original.slice(match.index + match[0].length)}`;
    lower = `${lower.slice(0, match.index)} ${lower.slice(match.index + match[0].length)}`;
  }
  return { original, lower };
}

export const tidy = (text: string) => text.replace(/\s+/g, ' ').replace(/^[\s,:;"'-]+|[\s,:;"'-]+$/g, '');

export function splitItems(text: string): string[] {
  const parts = text.split(/[,;\n]+/);
  const last = parts.pop() ?? '';
  return [...parts, ...last.split(/\s+ve\s+/iu)].map(tidy).filter(Boolean);
}

const UNITS = ['bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
const TENS = ['on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
const UNIT_PATTERN = UNITS.join('|');

/** Rakam ya da yazıyla 1–99 (ve "yüz"). */
export const NUMBER = `(?:\\d+|yüz|(?:${TENS.join('|')})(?: (?:${UNIT_PATTERN}))?|${UNIT_PATTERN})`;

export function toNumber(text: string): number {
  if (/^\d+$/.test(text)) return Number(text);
  if (text === 'yüz') return 100;
  return text.split(' ').reduce((sum, part) => sum + (TENS.indexOf(part) + 1) * 10 + (UNITS.indexOf(part) + 1), 0);
}

const POLITE = (stem: string, forms: string) => `${stem}(?:${forms})?`;

export const DELETE_VERB = [
  POLITE('sil', 'in|iniz|sene|elim|er misin|ebilir misin'),
  POLITE('kaldır', 'ın|sana|alım|ır mısın|abilir misin'),
  'çöpe at',
  POLITE('çıkar', 'ın|sana|alım|ır mısın|abilir misin'),
].join('|');

export const ADD_VERB = [
  POLITE('ekle', 'r misin|yebilir misin|yin|sene|yelim'),
  POLITE('yaz', 'ın|sana|alım|ar mısın|abilir misin'),
  POLITE('koy', 'un|sana|alım|ar mısın|abilir misin'),
].join('|');

export const CHANGE_VERB = [
  POLITE('yap', 'ın|sana|alım|ar mısın|abilir misin'),
  POLITE('değiştir', 'in|sene|elim|ir misin|ebilir misin'),
  POLITE('çevir', 'in|sene|elim|ir misin|ebilir misin'),
  POLITE('dönüştür', 'ün|sene|elim|ür müsün|ebilir misin'),
  POLITE('güncelle', 'r misin|yin|sene|yelim|yebilir misin'),
  POLITE('ayarla', 'r mısın|yın|sana|yalım|yabilir misin'),
  POLITE('al', 'ın|sana|alım|ır mısın|abilir misin'),
  POLITE('getir', 'in|sene|elim|ir misin'),
  'olsun',
].join('|');
