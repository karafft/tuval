import { MAX_CHART_POINTS, type WidgetSpec } from '../kutular/schema';
import { findCity } from './cities';
import { parseDate } from './dates';
import {
  ADD_VERB, capitalize, clip, NUMBER, remove, slice, splitItems, tidy, toNumber, word, type Utterance,
} from './text';

/** Kutu kurulabildiyse `spec`; niyet belli ama bilgi eksikse kullanıcıya ne yazacağını söyleyen `hint`. */
export type Draft = { spec: WidgetSpec } | { hint: string };
type Recognizer = (input: Utterance, now: Date) => Draft | null;

const FILLER = word(
  `bir|bana|benim|için|tane|yeni|kutu(?:su)?|lütfen|olarak|tuvale|ekrana|istiyorum|isterim|tut(?:alım)?|oluştur|aç|göster|kur|başlat|${ADD_VERB}|yap(?:ar mısın|abilir misin|alım)?|olsun|eder misin|edebilir misin|ister misin`,
);

/** Komut sözcüklerinden arta kalan metin başlık olur. */
function titleFrom(input: Utterance, patterns: RegExp[], fallback: string): string {
  const rest = [...patterns, FILLER].reduce(remove, input);
  const title = tidy(rest.original);
  return title ? capitalize(clip(title, 60)) : fallback;
}

/** "Not al: …" gibi açıkça içerik veren kalıplar; içindeki sözcükler komut sayılmaz. */
const NOTE_PREFIX = /^(?:(?:bir |şunu |bunu )?(?:not(?: (?:al|ekle|yaz|tut|düş|et))?|hatırlat(?:ma)?|unutma|aklımda (?:olsun|kalsın))\s*[:\-–]|(?:şunu |bunu )?not (?:al|et|düş|tut)(?![\p{L}]))\s*/u;
const NOTE_SUFFIX = /\s*(?:(?:diye )?(?:bir )?not (?:al|et|düş|tut|ekle|yaz)(?:ır mısın| misin)?|unutmayayım|unutmayalım|aklımda (?:olsun|kalsın))$/u;
const EMPTY_NOTE = /^(?:(?:bana |yeni |boş )*(?:bir )?(?:yeni |boş )?not(?: (?:kutusu|defteri))?(?: (?:al|ekle|aç|koy|oluştur|yap|istiyorum))?)$/u;

function noteSpec(text: string): Draft {
  const body = tidy(text).slice(0, 2000);
  return { spec: { type: 'note', title: 'Not', text: body } };
}

export const recognizeExplicitNote: Recognizer = (input) => {
  const prefix = NOTE_PREFIX.exec(input.lower);
  if (prefix) return noteSpec(slice(input, prefix[0].length).original);
  const suffix = NOTE_SUFFIX.exec(input.lower);
  if (suffix && suffix.index > 0) return noteSpec(slice(input, 0, suffix.index).original);
  return EMPTY_NOTE.test(input.lower) ? noteSpec('') : null;
};

const TODO_WORD = word("yapılacak\\p{L}*|(?:\\p{L}+ )?liste(?:si|m|miz)?|to-?do|görevler(?:im)?|alışveriş listesi\\p{L}*");
const TODO_PREFIX = /^[^:]*(?<![\p{L}])(?:liste(?:si|m|miz)?|yapılacak\p{L}*|to-?do|görevler(?:im)?|alınacaklar)\s*:/u;

function todoSpec(lower: string, items: string[]): Draft {
  const title = lower.includes('alışveriş') || lower.includes('alınacak') ? 'Alışveriş listesi' : 'Yapılacaklar';
  return { spec: { type: 'todo', title, items: items.map((text) => ({ text: clip(text, 200), done: false })) } };
}

export const recognizeExplicitTodo: Recognizer = (input) => {
  const prefix = TODO_PREFIX.exec(input.lower);
  if (!prefix) return null;
  return todoSpec(prefix[0], splitItems(slice(input, prefix[0].length).original));
};

const KNOWN_SITES: Record<string, string> = {
  github: 'GitHub', youtube: 'YouTube', google: 'Google', gmail: 'Gmail', linkedin: 'LinkedIn',
  instagram: 'Instagram', wikipedia: 'Wikipedia', spotify: 'Spotify', netflix: 'Netflix',
};
const SITE_ADDRESSES: Record<string, string> = {
  github: 'https://github.com', youtube: 'https://youtube.com', google: 'https://google.com',
  gmail: 'https://mail.google.com', linkedin: 'https://linkedin.com', instagram: 'https://instagram.com',
  wikipedia: 'https://tr.wikipedia.org', spotify: 'https://open.spotify.com', netflix: 'https://netflix.com',
};
const URL_TEXT = /(?:https?:\/\/|www\.)[^\s'"]+|(?<![\p{L}\p{N}@.])(?:[a-z0-9-]+\.)+(?:com|org|net|io|dev|app|edu|gov|tr|ai|co|me)(?:\.tr)?(?:\/[^\s'"]*)?(?![\p{L}\p{N}])/iu;
const LINK_WORD = word('(?:kısayol|bağlantı|link|adres)\\p{L}*');

const recognizeLink: Recognizer = (input) => {
  const found = URL_TEXT.exec(input.original);
  if (found) {
    const address = found[0].replace(/[),.;]+$/, '');
    const url = /^https?:\/\//i.test(address) ? address : `https://${address}`;
    if (!URL.canParse(url)) return null;
    const host = new URL(url).hostname.replace(/^www\./, '');
    return { spec: { type: 'link', title: clip(KNOWN_SITES[host.split('.')[0]!] ?? host, 60), url } };
  }
  if (!LINK_WORD.test(input.lower)) return null;
  const site = Object.keys(SITE_ADDRESSES).find((name) => word(`${name}(?:'\\p{L}+)?`).test(input.lower.replaceAll('ı', 'i')));
  return site
    ? { spec: { type: 'link', title: KNOWN_SITES[site]!, url: SITE_ADDRESSES[site]! } }
    : { hint: 'Kısayol için adresi de yaz, örneğin "https://github.com bağlantısını ekle".' };
};

const CHART_WORD = word('(?:grafi[kğ]|chart)\\p{L}*');
const CHART_KIND = word('(?:çizgi|sütun|çubuk)(?:lu)?');
const POINT = /^(.*?\p{L}.*?)\s*[:=]?\s*(-?\d+(?:[.,]\d+)?)(?:\s*(\p{L}+|%))?$/u;
const LOOSE_POINT = /(\p{L}+)\s*[:=]?\s*(-?\d+(?:[.,]\d+)?)/gu;
const CHART_VERB = word(`çiz|yap|göster|oluştur|${ADD_VERB}`);

/** "Pzt 3, Sal 5" biçimindeki etiket-değer çiftleri. */
function chartData(input: Utterance) {
  const colon = input.original.indexOf(':');
  let data = input;
  if (colon >= 0 && !/^\s*\d/.test(input.original.slice(colon + 1))) data = slice(input, colon + 1);
  else {
    const chartWord = CHART_WORD.exec(input.lower);
    const firstDigit = input.lower.search(/\d/);
    if (chartWord && chartWord.index < firstDigit) data = slice(input, chartWord.index + chartWord[0].length);
  }
  const cleaned = [CHART_WORD, CHART_VERB].reduce(remove, data).original;
  const segments = cleaned.split(/(?:[;\n]|,(?!\d)|\s+ve\s+)/u).map(tidy).filter(Boolean);
  const loose = segments.length === 1 ? [...segments[0]!.matchAll(LOOSE_POINT)] : [];
  const matches = loose.length > 1 ? loose : segments.map((segment) => POINT.exec(segment)).filter((match) => match !== null);
  return {
    points: matches.slice(0, MAX_CHART_POINTS).map((match) => ({
      label: clip(capitalize(tidy(match[1]!)), 24),
      value: Number(match[2]!.replace(',', '.')),
    })),
    unit: clip(matches.find((match) => match[3])?.[3] ?? '', 12),
  };
}

const recognizeChart: Recognizer = (input) => {
  if (!CHART_WORD.test(input.lower)) return null;
  const { points, unit } = chartData(input);
  if (points.length === 0) return { hint: 'Grafik için değerleri de yaz, örneğin "Çalışma grafiği: Pzt 3, Sal 5".' };

  const heading = slice(input, 0, Math.max(0, input.original.indexOf(':')));
  const title = titleFrom(heading, [CHART_KIND, word('çiz')], 'Grafik');
  return { spec: { type: 'chart', title, kind: word('çizgi(?:li)?|trend').test(input.lower) ? 'line' : 'bar', points, unit } };
};

const COUNTDOWN_CUE = word(
  "geri ?sayım\\p{L}*|geriye say\\p{L}*|geri say(?:sın|alım)?|(?:kaç (?:gün|hafta|saat)|ne kadar(?: zaman| süre)?) (?:kaldı|var)(?: acaba)?|(?:gün|hafta|ay) (?:kaldı|var)",
);
const PROGRESS = word('ilerleme (?:çubu\\p{L}+|bar\\p{L}*|çizgi\\p{L}*)');

const WEEKDAY = word('(?:pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|pazar)(?: günü)?');

function countdownTitle(input: Utterance, datePatterns: RegExp[]): string {
  const isNewYear = /yılbaşı|yeni yıl/u.test(input.lower);
  const noise = [
    PROGRESS, ...datePatterns, COUNTDOWN_CUE, WEEKDAY, word('tarihi(?:ne|nde)?|kaldı|var|kala|acaba'), /[?!]/u,
  ];
  const title = titleFrom(input, noise, isNewYear ? 'Yılbaşı' : 'Geri sayım');
  // "sınavıma", "tatilime" → yönelme eki başlıkta kalmasın.
  return title.replace(/(?<=[ıiuü]m)[ae]$/u, '');
}

const recognizeCountdown: Recognizer = (input, now) => {
  if (!COUNTDOWN_CUE.test(input.lower)) return null;
  const date = parseDate(input.lower, now);
  if (date && date.target === null) return { hint: 'Bu tarih takvimde yok. Geçerli bir tarih yaz, örneğin "15 Ocak".' };
  return {
    spec: {
      type: 'countdown',
      title: countdownTitle(input, date?.patterns ?? []),
      target: date?.target ?? null,
      showProgress: PROGRESS.test(input.lower),
    },
  };
};

const WEATHER_CUE = word(
  "hava(?:sı(?:nı|na)?|yı|lar(?:ı)?)?|hava durumu\\p{L}*|kaç derece|sıcaklık\\p{L}*|yağmur (?:yağ\\p{L}+|var)",
);

const recognizeWeather: Recognizer = (input) => {
  if (!WEATHER_CUE.test(input.lower)) return null;
  const city = findCity(input);
  return city
    ? { spec: { type: 'weather', title: clip(city.name, 60), city: clip(city.name, 80) } }
    : { hint: 'Hangi şehrin havasını istediğini yaz, örneğin "Ankara\'da hava".' };
};

const COUNTER_CUE = word('(?:sayaç|sayac)\\p{L}*|sayayım|sayalım|saymak|say(?:sın)?|takibi|takip et\\p{L}*');
const GOAL_PATTERNS = [
  word(`hedef(?:i|im|imiz)?\\s*[:=]?\\s*(?<goal>${NUMBER})(?:'\\p{L}+)?(?: (?<unit>\\p{L}+))?`),
  word(`(?:günde|haftada|günlük|haftalık) (?<goal>${NUMBER})(?: (?<unit>\\p{L}+))?`),
  word(`(?<goal>${NUMBER}) (?<unit>\\p{L}+) hedef\\p{L}*`),
];
const NOT_A_UNIT = /^(?:olsun|koy|ekle|yap|için|hedef\p{L}*|say\p{L}*|geri)$/u;

const recognizeCounter: Recognizer = (input) => {
  if (!COUNTER_CUE.test(input.lower)) return null;
  const pattern = GOAL_PATTERNS.find((candidate) => candidate.test(input.lower));
  const groups = pattern?.exec(input.lower)?.groups;
  const goal = groups ? toNumber(groups.goal!) : null;
  const unit = groups?.unit && !NOT_A_UNIT.test(groups.unit) ? clip(groups.unit, 20) : '';

  const heading = slice(input, 0, input.lower.search(COUNTER_CUE));
  const title = titleFrom(heading, [...(pattern ? [pattern] : []), word('hedef\\p{L}*')], 'Sayaç');
  return { spec: { type: 'counter', title, count: 0, goal: goal && goal >= 1 ? goal : null, unit } };
};

const CLOCK_WORD = word('saat(?:i|ini|leri)?');
const CLOCK_REQUEST = word(`saat(?:i|ini)? kaç|dünya saati|saat(?:i|ini)? (?:${ADD_VERB}|göster|aç)|saat kutusu`);

const recognizeClock: Recognizer = (input) => {
  if (!CLOCK_WORD.test(input.lower)) return null;
  const city = findCity(input);
  if (!city && !CLOCK_REQUEST.test(input.lower) && !/^(?:bir )?saat$/u.test(input.lower)) return null;
  return {
    spec: {
      type: 'clock',
      title: city ? `${city.name} saati` : 'Saat',
      timeZone: city?.timeZone ?? 'Europe/Istanbul',
    },
  };
};

const recognizeTodo: Recognizer = (input) => (TODO_WORD.test(input.lower) ? todoSpec(input.lower, []) : null);

// Sıra önemlidir: daha belirgin ipuçları önce denenir ("geri sayım" sayaçtan, "saat 09:00" saat kutusundan önce).
const RECOGNIZERS: Recognizer[] = [
  recognizeLink, recognizeChart, recognizeCountdown, recognizeWeather, recognizeCounter, recognizeClock, recognizeTodo,
];

export function recognizeWidget(input: Utterance, now: Date): Draft | null {
  for (const recognize of RECOGNIZERS) {
    const draft = recognize(input, now);
    if (draft) return draft;
  }
  return null;
}
