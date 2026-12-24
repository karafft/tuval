import type { PlacedWidget, WidgetSpec, WidgetType } from '../kutular/schema';
import { findCity } from './cities';
import { IntentError, type Command } from './command';
import { parseDate } from './dates';
import {
  ADD_VERB, capitalize, CHANGE_VERB, clip, DELETE_VERB, ending, NUMBER, slice, splitItems, tidy, toNumber, word, type Utterance,
} from './text';

export interface EditContext {
  now: Date;
  widgets: PlacedWidget[];
  selectedId: string | null;
}

type Editor = (input: Utterance, ctx: EditContext) => Command | null;

const TYPE_WORDS: Record<WidgetType, RegExp> = {
  note: word('not(?:u|um|umu|umun|un|unu|unun|a|lar|ları)?'),
  todo: word('(?:liste|yapılacak)\\p{L}*|görevler\\p{L}*'),
  countdown: word('geri ?sayım\\p{L}*'),
  link: word('(?:bağlantı|link|kısayol)\\p{L}*'),
  clock: word('saat(?:i|ini|imi|in|e)?'),
  weather: word('hava\\p{L}{0,3}(?: durumu\\p{L}*)?'),
  chart: word('grafi[kğ]\\p{L}*'),
  counter: word('saya[çc]\\p{L}*'),
};

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const CASE_ENDING = "(?:'\\p{L}+|[sy]?[ıiuü]n?[ıiuüae]?|n[ıiuü]n|y?[ae]|d[ae]n?)?";

const unsupported = (message: string): Command => ({ action: 'unsupported', message });
const NO_SUCH_WIDGET = unsupported('Tuvalde bunu uygulayabileceğim bir kutu yok.');

/**
 * Hedef: seçili kutu, sonra başlık/tür eşleşmesi, sonra tek aday.
 * `reference` yalnızca kutuyu anan bölümdür; yeni değer (başlık, madde) eşleşmeye katılmaz.
 */
function resolveTarget(reference: string, ctx: EditContext, types?: WidgetType[]): PlacedWidget | null {
  const candidates = types ? ctx.widgets.filter((widget) => types.includes(widget.spec.type)) : ctx.widgets;
  const titled = candidates.filter((widget) =>
    word(`${escape(widget.spec.title.toLocaleLowerCase('tr'))}${CASE_ENDING}`).test(reference),
  );
  const named = (Object.keys(TYPE_WORDS) as WidgetType[]).filter((type) => TYPE_WORDS[type].test(reference));
  const matches = titled.length > 0 ? titled : named.length > 0 ? candidates.filter((w) => named.includes(w.spec.type)) : candidates;

  const selected = matches.find((widget) => widget.id === ctx.selectedId);
  if (selected) return selected;
  if (matches.length > 1) throw new IntentError('ambiguous');
  return matches[0] ?? null;
}

function update(
  reference: string,
  ctx: EditContext,
  types: WidgetType[] | undefined,
  change: (spec: WidgetSpec) => WidgetSpec | Command,
): Command {
  const target = resolveTarget(reference, ctx, types);
  if (!target) return NO_SUCH_WIDGET;
  const next = change(target.spec);
  return 'action' in next ? next : { action: 'update', targetId: target.id, spec: next };
}

const TO_LIST = '(?:listeye|listeme|listemize|listesine|yapılacaklara|yapılacaklarıma)';
const ADD_AFTER = new RegExp(`^(?<ref>(?:.*? )?${TO_LIST}) (?<items>.+?) (?:${ADD_VERB})$`, 'du');
const ADD_BEFORE = new RegExp(`^(?<items>.+?) (?<ref>(?:alışveriş |yapılacaklar )?${TO_LIST}) (?:${ADD_VERB})$`, 'du');

const addItems: Editor = (input, ctx) => {
  const match = ADD_AFTER.exec(input.lower) ?? ADD_BEFORE.exec(input.lower);
  if (!match) return null;
  const said = splitItems(input.original.slice(...match.indices!.groups!.items!));
  // "yumurtayı listeye ekle": belirtme eki maddeye yazılmaz. Kısa sözcükler ("çayı") olduğu gibi kalır.
  const texts = said.map((text) => text.replace(/(?<=\p{L}{3}[aeıioöuü])y[ıiuü]$/u, ''));
  const added = texts.map((text) => ({ text, done: false }));
  // Listesi yoksa yeni bir liste açılır.
  if (!ctx.widgets.some((widget) => widget.spec.type === 'todo')) {
    const title = match.groups!.ref!.includes('alışveriş') ? 'Alışveriş listesi' : 'Yapılacaklar';
    return { action: 'create', spec: { type: 'todo', title, items: added } };
  }
  return update(match.groups!.ref!, ctx, ['todo'], (spec) =>
    spec.type === 'todo' ? { ...spec, items: [...spec.items, ...added] } : spec,
  );
};

const REMOVE_ITEM = new RegExp(
  `^(?<ref>(?:.*? )?(?:listeden|listemden|listesinden|yapılacaklardan|yapılacaklarımdan)) (?<item>.+?) (?:${DELETE_VERB})$`,
  'u',
);

const removeItem: Editor = (input, ctx) => {
  const match = REMOVE_ITEM.exec(input.lower);
  if (!match) return null;
  const { ref, item } = match.groups!;
  const said = word(`(?:${escape(item!)})`);
  return update(ref!, ctx, ['todo'], (spec) => {
    if (spec.type !== 'todo') return spec;
    const isSaid = (text: string) => {
      const lower = text.toLocaleLowerCase('tr');
      return said.test(lower) || word(`${escape(lower)}${CASE_ENDING}`).test(item!);
    };
    const items = spec.items.filter((entry) => !isSaid(entry.text));
    return items.length < spec.items.length ? { ...spec, items } : unsupported(`Listede "${item}" diye bir madde yok.`);
  });
};

const PROGRESS = word('ilerleme (?:çubu\\p{L}+|bar\\p{L}*|çizgi\\p{L}*)');
const HIDE_ENDING = ending(`${DELETE_VERB}|gizle|kapat|istemiyorum|olmasın`);
const SHOW_ENDING = ending(`${ADD_VERB}|${CHANGE_VERB}|göster(?:ir misin)?|aç|istiyorum|lazım`);

const toggleProgress: Editor = (input, ctx) => {
  const found = PROGRESS.exec(input.lower);
  if (!found || parseDate(input.lower, ctx.now)) return null;
  const show = !HIDE_ENDING.test(input.lower);
  if (show && !SHOW_ENDING.test(input.lower)) return null;
  return update(input.lower.slice(0, found.index), ctx, ['countdown'], (spec) =>
    spec.type === 'countdown' ? { ...spec, showProgress: show } : spec,
  );
};

const CHART_KIND = word('(?<kind>çizgi|sütun|çubu[kğ])(?:lu|ye|ya|a)?(?: grafi[kğ]\\p{L}*)?(?: (?:olarak|şeklinde|haline|hâline))?');
const KIND_ENDING = ending(`${CHANGE_VERB}|göster(?:ir misin)?`);

const changeChartKind: Editor = (input, ctx) => {
  const found = CHART_KIND.exec(input.lower);
  if (!found || !KIND_ENDING.test(input.lower) || /\d/.test(input.lower)) return null;
  if (!ctx.widgets.some((widget) => widget.spec.type === 'chart')) return null;
  const kind = found.groups!.kind === 'çizgi' ? 'line' : 'bar';
  return update(input.lower.slice(0, found.index), ctx, ['chart'], (spec) =>
    spec.type === 'chart' ? { ...spec, kind } : spec,
  );
};

const GOAL = new RegExp(
  `^(?<ref>.*?)(?<![\\p{L}])hedef(?:i|ini|imi|ni)? (?<goal>${NUMBER})(?:'\\p{L}+)?(?: (?<unit>\\p{L}+))? (?:${CHANGE_VERB})$`,
  'u',
);

const changeGoal: Editor = (input, ctx) => {
  const match = GOAL.exec(input.lower);
  if (!match) return null;
  const { ref, goal, unit } = match.groups!;
  return update(ref!, ctx, ['counter'], (spec) =>
    spec.type === 'counter' ? { ...spec, goal: toNumber(goal!), unit: unit && unit !== 'olarak' ? unit : spec.unit } : spec,
  );
};

const NEW_TITLE = new RegExp(
  `^(?<ref>.*?)(?<![\\p{L}])(?:başlığını|başlığı|adını|ismini|adı|ismi) (?<value>.+?)(?: olarak)? (?:${CHANGE_VERB}|koy)$`,
  'du',
);

const changeTitle: Editor = (input, ctx) => {
  const match = NEW_TITLE.exec(input.lower);
  if (!match) return null;
  const value = capitalize(tidy(input.original.slice(...match.indices!.groups!.value!)));
  return update(match.groups!.ref!, ctx, undefined, (spec) => ({ ...spec, title: value }));
};

const NEW_CITY = new RegExp(
  `^(?<ref>.*?)(?<![\\p{L}])(?:şehri|şehrini|şehir|konumu|konumunu) (?<value>.+?)(?: olarak)? (?:${CHANGE_VERB})$`,
  'du',
);

const changeCity: Editor = (input, ctx) => {
  const match = NEW_CITY.exec(input.lower);
  if (!match) return null;
  const value = slice(input, ...match.indices!.groups!.value!);
  const city = findCity(value);
  const name = city?.name ?? capitalize(tidy(value.original.replace(/'\p{L}+$/u, '')));
  return update(match.groups!.ref!, ctx, ['weather', 'clock'], (spec) => {
    // Başlığı eski şehrin adı olan kutu yeni şehrin adını alır.
    if (spec.type === 'weather') return { ...spec, title: spec.title === spec.city ? clip(name, 60) : spec.title, city: name };
    if (spec.type !== 'clock') return spec;
    return city
      ? { ...spec, title: `${city.name} saati`, timeZone: city.timeZone }
      : unsupported(`"${name}" için saat dilimini bilmiyorum.`);
  });
};

const DATE_CHANGE = new RegExp(
  `^(?<ref>.*?)(?<![\\p{L}])(?:tarihini|tarihi|geri ?sayımı(?:nı)?) (?<value>.+?) (?:${CHANGE_VERB})$`,
  'u',
);

const changeDate: Editor = (input, ctx) => {
  const match = DATE_CHANGE.exec(input.lower);
  if (!match) return null;
  const date = parseDate(match.groups!.value!, ctx.now);
  if (!date) return null;
  if (!date.target) return unsupported('Bu tarih takvimde yok.');
  return update(match.groups!.ref!, ctx, ['countdown'], (spec) =>
    spec.type === 'countdown' ? { ...spec, target: date.target } : spec,
  );
};

type Placement = Extract<Command, { action: 'delete' | 'resize' | 'move' }>;
type Action = Placement extends infer C ? (C extends Placement ? Omit<C, 'targetId'> : never) : never;

const direction = (pattern: string) =>
  ending(`${pattern}(?: doğru)? (?:taşı(?:r mısın|yın|yalım|sana)?|kaydır(?:ır mısın|ın|alım)?|al(?:ır mısın)?|çek(?:er misin)?|götür|gönder)`);
const sizing = (verb: string, adjective: string) =>
  ending(`${verb}(?:ün|sene|elim|ür müsün|ebilir misin)?|(?:daha|biraz) ${adjective}(?: (?:${CHANGE_VERB}))?`);

const PLACEMENT: [RegExp, Action][] = [
  [direction('sağ(?:a| tarafa)'), { action: 'move', direction: 'right' }],
  [direction('sol(?:a| tarafa)'), { action: 'move', direction: 'left' }],
  [direction('(?:yukarı(?:ya)?|üste)'), { action: 'move', direction: 'up' }],
  [direction('(?:aşağı(?:ya)?|alta)'), { action: 'move', direction: 'down' }],
  [sizing('(?:büyüt|büyült)', 'büyük'), { action: 'resize', direction: 'bigger' }],
  [sizing('küçült', 'küçük'), { action: 'resize', direction: 'smaller' }],
  [ending(DELETE_VERB), { action: 'delete' }],
];

const place: Editor = (input, ctx) => {
  for (const [pattern, action] of PLACEMENT) {
    const found = pattern.exec(input.lower);
    if (!found) continue;
    const reference = input.lower.slice(0, found.index);
    if (word('hepsini|tümünü|her şeyi|bütün kutuları').test(reference)) {
      return unsupported('Kutuları tek tek değiştirebiliyorum. Hangi kutu olduğunu yaz.');
    }
    const target = resolveTarget(reference, ctx);
    return target ? { ...action, targetId: target.id } : NO_SUCH_WIDGET;
  }
  return null;
};

// Sıra önemlidir: "listeden süt sil" ve "ilerleme çubuğunu kaldır" kutuyu silmemeli.
const EDITORS: Editor[] = [
  addItems, removeItem, toggleProgress, changeChartKind, changeGoal, changeTitle, changeCity, changeDate, place,
];

export function recognizeEdit(input: Utterance, ctx: EditContext): Command | null {
  for (const edit of EDITORS) {
    const command = edit(input, ctx);
    if (command) return command;
  }
  return null;
}
