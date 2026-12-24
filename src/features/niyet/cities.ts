import { capitalize, type Utterance } from './text';

const DEFAULT_TIME_ZONE = 'Europe/Istanbul';

const WORLD_CITIES: Record<string, string> = {
  'New York': 'America/New_York', Washington: 'America/New_York', Boston: 'America/New_York', Miami: 'America/New_York',
  Toronto: 'America/Toronto', Chicago: 'America/Chicago', 'Los Angeles': 'America/Los_Angeles',
  'San Francisco': 'America/Los_Angeles', Seattle: 'America/Los_Angeles', Vancouver: 'America/Vancouver',
  'Mexico City': 'America/Mexico_City', 'São Paulo': 'America/Sao_Paulo', 'Buenos Aires': 'America/Argentina/Buenos_Aires',
  Londra: 'Europe/London', London: 'Europe/London', Dublin: 'Europe/Dublin', Lizbon: 'Europe/Lisbon',
  Paris: 'Europe/Paris', Berlin: 'Europe/Berlin', Münih: 'Europe/Berlin', Frankfurt: 'Europe/Berlin',
  Amsterdam: 'Europe/Amsterdam', Brüksel: 'Europe/Brussels', Madrid: 'Europe/Madrid', Barselona: 'Europe/Madrid',
  Roma: 'Europe/Rome', Milano: 'Europe/Rome', Viyana: 'Europe/Vienna', Zürih: 'Europe/Zurich',
  Prag: 'Europe/Prague', Varşova: 'Europe/Warsaw', Atina: 'Europe/Athens', Stockholm: 'Europe/Stockholm',
  Oslo: 'Europe/Oslo', Kopenhag: 'Europe/Copenhagen', Helsinki: 'Europe/Helsinki', Moskova: 'Europe/Moscow',
  Bakü: 'Asia/Baku', Tahran: 'Asia/Tehran', Dubai: 'Asia/Dubai', Doha: 'Asia/Qatar', Riyad: 'Asia/Riyadh',
  Kahire: 'Africa/Cairo', Lagos: 'Africa/Lagos', Nairobi: 'Africa/Nairobi', Johannesburg: 'Africa/Johannesburg',
  Delhi: 'Asia/Kolkata', Mumbai: 'Asia/Kolkata', Bangkok: 'Asia/Bangkok', Singapur: 'Asia/Singapore',
  'Hong Kong': 'Asia/Hong_Kong', Pekin: 'Asia/Shanghai', Şangay: 'Asia/Shanghai', Seul: 'Asia/Seoul',
  Tokyo: 'Asia/Tokyo', Sidney: 'Australia/Sydney', Sydney: 'Australia/Sydney', Melbourne: 'Australia/Melbourne',
  Auckland: 'Pacific/Auckland',
};

const TURKISH_CITIES = (
  'İstanbul Ankara İzmir Adana Adıyaman Afyon Ağrı Aksaray Amasya Antalya Ardahan Artvin Aydın Balıkesir Bartın Batman ' +
  'Bayburt Bilecik Bingöl Bitlis Bolu Burdur Bursa Çanakkale Çankırı Çorum Denizli Diyarbakır Düzce Edirne Elazığ Erzincan ' +
  'Erzurum Eskişehir Gaziantep Giresun Gümüşhane Hakkari Hatay Iğdır Isparta Kahramanmaraş Karabük Karaman Kars Kastamonu ' +
  'Kayseri Kilis Kırıkkale Kırklareli Kırşehir Kocaeli Konya Kütahya Malatya Manisa Mardin Mersin Muğla Muş Nevşehir Niğde ' +
  'Ordu Osmaniye Rize Sakarya Samsun Siirt Sinop Sivas Şanlıurfa Şırnak Tekirdağ Tokat Trabzon Tunceli Uşak Van Yalova ' +
  'Yozgat Zonguldak'
).split(' ');

/** "I" Türkçe küçültmede "ı" olduğu için "Istanbul" gibi yazımlar tek biçime indirilir. */
const fold = (text: string) => text.toLocaleLowerCase('tr').replaceAll('ı', 'i');

const SUFFIX = "(?:'\\p{L}+|(?:n?[dt][ae](?:ki)?|n?[iuü]n|y?[ae])?)";
const KNOWN = [...TURKISH_CITIES, ...Object.keys(WORLD_CITIES)].map((name) => ({
  name,
  pattern: new RegExp(`(?<![\\p{L}\\p{N}])${fold(name)}${SUFFIX}(?![\\p{L}\\p{N}])`, 'u'),
}));

const NOT_A_CITY = /^(?:bugün|yarın|hafta|şu an|şimdi|hava|dışarı|bir|bana|saat|güncel|haftalık|dünya|yerel|burada|orada)/u;
const WITH_APOSTROPHE = /(\p{L}{2,})'(?:n?[dt][ae](?:ki)?|n?[ıiuü]n)(?![\p{L}])/u;
const BEFORE_WEATHER = /(?<![\p{L}])(\p{Lu}\p{L}+)\s+(?:[Hh]ava|HAVA)/u;

export interface City {
  name: string;
  timeZone: string;
  /** Cümlede kapladığı ifade. */
  pattern: RegExp;
}

export function findCity({ original, lower }: Utterance): City | null {
  const folded = lower.replaceAll('ı', 'i');
  const known = KNOWN.find(({ pattern }) => pattern.test(folded));
  if (known) {
    const match = known.pattern.exec(folded)!;
    return {
      name: known.name,
      timeZone: WORLD_CITIES[known.name] ?? DEFAULT_TIME_ZONE,
      pattern: new RegExp(lower.slice(match.index, match.index + match[0].length), 'u'),
    };
  }

  // Listede olmayan yerler: yalnızca kesme işaretli ek ya da "Bodrum hava" gibi büyük harfli ad.
  const match = WITH_APOSTROPHE.exec(original) ?? BEFORE_WEATHER.exec(original);
  const name = match?.[1];
  if (!name || NOT_A_CITY.test(name.toLocaleLowerCase('tr'))) return null;
  return {
    name: capitalize(name),
    timeZone: DEFAULT_TIME_ZONE,
    pattern: new RegExp(match[0].toLocaleLowerCase('tr').replace(/\s+hava$/u, ''), 'u'),
  };
}
