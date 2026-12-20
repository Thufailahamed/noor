/**
 * Coarse regions, the finest place NOOR Wave may ever share. They come from the country of the prayer place, never
 * from coordinates, and are worked out on the device.
 */
import type { StringKey } from '../i18n';
import type { RegionBucket } from './types';

const COUNTRIES: Record<RegionBucket, string> = {
  'north-america': 'US CA GL BM',
  'latin-america': 'MX GT BZ SV HN NI CR PA CU JM HT DO PR BS BB TT GD LC VC AG DM KN CO VE GY SR GF EC PE BO BR PY UY AR CL',
  'western-europe': 'GB IE FR BE NL LU DE CH AT IT ES PT AD MC SM VA MT DK NO SE FI IS LI',
  'eastern-europe': 'PL CZ SK HU RO BG MD UA BY RU EE LV LT SI HR BA RS ME XK MK AL GR CY',
  'north-africa': 'MA DZ TN LY EG SD EH MR',
  'west-africa': 'SN GM GW GN SL LR CI ML BF GH TG BJ NE NG CV TD CM GA GQ CF CG CD ST',
  'east-africa': 'ET ER DJ SO KE UG TZ RW BI SS MG KM MU SC YT RE',
  'southern-africa': 'ZA NA BW ZW ZM MW MZ LS SZ AO',
  'middle-east': 'SA AE QA BH KW OM YE IQ IR SY LB JO PS IL TR',
  'central-asia': 'KZ UZ TM KG TJ AF AZ GE AM',
  'south-asia': 'PK IN BD LK NP BT MV',
  'southeast-asia': 'ID MY SG BN TH VN KH LA MM PH TL',
  'east-asia': 'CN JP KR KP TW HK MO MN',
  oceania: 'AU NZ PG FJ SB VU NC PF WS TO KI TV NR FM MH PW GU',
};

const BY_COUNTRY = new Map(Object.entries(COUNTRIES).flatMap(([region, list]) => list.split(' ').map((cc) => [cc, region as RegionBucket] as const)));

export const REGIONS = Object.keys(COUNTRIES) as RegionBucket[];

export const regionOf = (cc: string | null | undefined): RegionBucket | null => (cc ? (BY_COUNTRY.get(cc.toUpperCase()) ?? null) : null);

export const REGION_LABEL: Record<RegionBucket, StringKey> = {
  'north-america': 'waveRegionNorthAmerica',
  'latin-america': 'waveRegionLatinAmerica',
  'western-europe': 'waveRegionWesternEurope',
  'eastern-europe': 'waveRegionEasternEurope',
  'north-africa': 'waveRegionNorthAfrica',
  'west-africa': 'waveRegionWestAfrica',
  'east-africa': 'waveRegionEastAfrica',
  'southern-africa': 'waveRegionSouthernAfrica',
  'middle-east': 'waveRegionMiddleEast',
  'central-asia': 'waveRegionCentralAsia',
  'south-asia': 'waveRegionSouthAsia',
  'southeast-asia': 'waveRegionSoutheastAsia',
  'east-asia': 'waveRegionEastAsia',
  oceania: 'waveRegionOceania',
};
