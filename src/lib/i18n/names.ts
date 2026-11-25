export const engLocaleNames: Readonly<Record<string, string>> = {
  af: 'Afrikaans',
  am: 'Amharic',
  ar: 'Arabic',
  ast: 'Asturian',
  az: 'Azerbaijani',
  ba: 'Bashkir',
  be: 'Belarusian',
  bg: 'Bulgarian',
  bn: 'Bengali',
  br: 'Breton',
  bs: 'Bosnian',
  ca: 'Catalan',
  ceb: 'Cebuano',
  cs: 'Czech',
  cy: 'Welsh',
  da: 'Danish',
  de: 'German',
  el: 'Greek',
  en: 'English',
  es: 'Spanish',
  et: 'Estonian',
  fa: 'Persian',
  ff: 'Fulah',
  fi: 'Finnish',
  fr: 'French',
  fy: 'Western Frisian',
  ga: 'Irish',
  gd: 'Scottish Gaelic',
  gl: 'Galician',
  gu: 'Gujarati',
  ha: 'Hausa',
  he: 'Hebrew',
  hi: 'Hindi',
  hr: 'Croatian',
  ht: 'Haitian Creole',
  hu: 'Hungarian',
  hy: 'Armenian',
  id: 'Indonesian',
  ig: 'Igbo',
  ilo: 'Iloko',
  is: 'Icelandic',
  it: 'Italian',
  ja: 'Japanese',
  jv: 'Javanese',
  ka: 'Georgian',
  kk: 'Kazakh',
  km: 'Khmer',
  kn: 'Kannada',
  ko: 'Korean',
  lb: 'Luxembourgish',
  lg: 'Ganda',
  ln: 'Lingala',
  lo: 'Lao',
  lt: 'Lithuanian',
  lv: 'Latvian',
  mg: 'Malagasy',
  mi: 'Maori',
  mk: 'Macedonian',
  ml: 'Malayalam',
  mn: 'Mongolian',
  mr: 'Marathi',
  ms: 'Malay',
  my: 'Burmese',
  ne: 'Nepali',
  nl: 'Dutch',
  no: 'Norwegian',
  ns: 'Northern Sotho',
  oc: 'Occitan',
  or: 'Odia',
  pa: 'Punjabi',
  pl: 'Polish',
  ps: 'Pashto',
  pt: 'Portuguese',
  ro: 'Romanian',
  ru: 'Russian',
  sd: 'Sindhi',
  si: 'Sinhala',
  sk: 'Slovak',
  sl: 'Slovenian',
  so: 'Somali',
  sq: 'Albanian',
  sr: 'Serbian',
  ss: 'Swati',
  su: 'Sundanese',
  sv: 'Swedish',
  sw: 'Swahili',
  ta: 'Tamil',
  th: 'Thai',
  tl: 'Tagalog',
  tn: 'Tswana',
  tr: 'Turkish',
  uk: 'Ukrainian',
  ur: 'Urdu',
  uz: 'Uzbek',
  vi: 'Vietnamese',
  wo: 'Wolof',
  xh: 'Xhosa',
  yi: 'Yiddish',
  yo: 'Yoruba',
  zh: 'Chinese',
  zu: 'Zulu',
}

const displayNames = new Map<string, Intl.DisplayNames | undefined>()

function intlLocale(code: string): string {
  return code === 'ns' ? 'nso' : code
}

function displayNamesFor(displayLocale: string): Intl.DisplayNames | undefined {
  const requested = intlLocale(displayLocale)
  if (!displayNames.has(requested)) {
    let formatter: Intl.DisplayNames | undefined
    try {
      if (Intl.DisplayNames.supportedLocalesOf([requested]).length > 0) {
        formatter = new Intl.DisplayNames([requested], {
          type: 'language',
          fallback: 'none',
        })
      }
    } catch {}
    displayNames.set(requested, formatter)
  }
  return displayNames.get(requested)
}

export function localeDisplayName(code: string, displayLocale: string): string {
  try {
    const name = displayNamesFor(displayLocale)?.of(intlLocale(code))
    if (name && name.toLowerCase() !== intlLocale(code).toLowerCase()) {
      return name
    }
  } catch {}
  return displayLocale === 'en' ? (engLocaleNames[code] ?? code) : code.toUpperCase()
}

export interface LocaleLabels {
  native: string
  localized: string
  english: string
}

export function localeLabels(code: string, displayLocale: string): LocaleLabels {
  return {
    native: localeDisplayName(code, code),
    localized: localeDisplayName(code, displayLocale),
    english: engLocaleNames[code] ?? code,
  }
}

function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

export function matchesLocaleSearch(code: string, labels: LocaleLabels, query: string): boolean {
  return normalizeSearch(`${labels.native} ${labels.localized} ${labels.english} ${code}`).includes(
    normalizeSearch(query),
  )
}
