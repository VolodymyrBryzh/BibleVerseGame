/**
 * Canonical IANA time zone names.
 *
 * Browsers often report legacy alias names (e.g. `Europe/Kiev` on
 * Chrome/Windows) because their ICU data still uses older tzdb aliases.
 * Normalize these aliases to the current canonical names for display and
 * storage. Values not present in the map are returned unchanged.
 */
const TIME_ZONE_ALIASES: Record<string, string> = {
  // Europe
  'europe/kiev': 'Europe/Kyiv',
  'europe/uzhgorod': 'Europe/Kyiv',
  'europe/zaporozhye': 'Europe/Kyiv',
  'europe/tiraspol': 'Europe/Chisinau',
  'europe/belfast': 'Europe/London',
  'europe/nicosia': 'Asia/Nicosia',
  'asia/istanbul': 'Europe/Istanbul',
  'atlantic/faeroe': 'Atlantic/Faroe',

  // Asia
  'asia/calcutta': 'Asia/Kolkata',
  'asia/saigon': 'Asia/Ho_Chi_Minh',
  'asia/rangoon': 'Asia/Yangon',
  'asia/katmandu': 'Asia/Kathmandu',
  'asia/macao': 'Asia/Macau',
  'asia/dacca': 'Asia/Dhaka',
  'asia/ashkhabad': 'Asia/Ashgabat',
  'asia/thimbu': 'Asia/Thimphu',
  'asia/chungking': 'Asia/Shanghai',
  'asia/chongqing': 'Asia/Shanghai',
  'asia/harbin': 'Asia/Shanghai',
  'asia/tel_aviv': 'Asia/Jerusalem',
  'asia/ulan_bator': 'Asia/Ulaanbaatar',
  'asia/choibalsan': 'Asia/Ulaanbaatar',
  'asia/kashgar': 'Asia/Urumqi',

  // Americas
  'america/godthab': 'America/Nuuk',
  'america/buenos_aires': 'America/Argentina/Buenos_Aires',
  'america/catamarca': 'America/Argentina/Catamarca',
  'america/cordoba': 'America/Argentina/Cordoba',
  'america/jujuy': 'America/Argentina/Jujuy',
  'america/mendoza': 'America/Argentina/Mendoza',
  'america/indianapolis': 'America/Indiana/Indianapolis',
  'america/louisville': 'America/Kentucky/Louisville',
  'america/knox_in': 'America/Indiana/Knox',
  'america/fort_wayne': 'America/Indiana/Indianapolis',
  'america/atka': 'America/Adak',
  'america/ensenada': 'America/Tijuana',
  'america/porto_acre': 'America/Rio_Branco',
  'america/rosario': 'America/Argentina/Cordoba',
  'america/shiprock': 'America/Denver',
  'america/virgin': 'America/Puerto_Rico',
  'pacific/samoa': 'Pacific/Pago_Pago',

  // Oceania / Pacific
  'pacific/enderbury': 'Pacific/Kanton',
  'pacific/truk': 'Pacific/Port_Moresby',
  'pacific/ponape': 'Pacific/Guadalcanal',

  // Legacy US names
  'us/eastern': 'America/New_York',
  'us/central': 'America/Chicago',
  'us/mountain': 'America/Denver',
  'us/pacific': 'America/Los_Angeles',
  'us/alaska': 'America/Anchorage',
  'us/hawaii': 'Pacific/Honolulu',
  'us/arizona': 'America/Phoenix',
};

export function canonicalTimeZone(timeZone: string | null | undefined): string {
  const value = (timeZone || '').trim();
  if (!value) return 'UTC';
  return TIME_ZONE_ALIASES[value.toLowerCase()] ?? value;
}
