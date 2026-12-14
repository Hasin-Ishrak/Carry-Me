/**
 * Keyword-only delivery areas per zone. The public list deliberately carries no
 * descriptions: merchants pick a name, dispatchers group by name.
 */
export const ZONE_AREAS = {
  'Dhaka North': [
    'Mirpur',
    'Pallabi',
    'Rupnagar',
    'Kalshi',
    'Kazipara',
    'Shewrapara',
    'Kafrul',
    'Darus Salam',
    'Kalyanpur',
    'Shah Ali',
    'Gabtoli',
    'Baishteki',
    'Mohammadpur',
    'Adabor',
    'Lalmatia',
    'Shyamoli',
    'Bosila',
    'Nobodoy Housing',
    'Pisciculture Housing',
    'Shekertek',
    'Gulshan',
    'Banani',
    'Baridhara',
    'Baridhara DOHS',
    'Mohakhali',
    'Niketan',
    'Bashundhara R/A',
    'Vatara',
    'Badda',
    'Rampura',
    'Satarkul',
    'Beraid',
    'Tejgaon',
    'Karwan Bazar',
    'Farmgate',
    'Tejturi Bazar',
    'Sher-e-Bangla Nagar',
    'Agargaon',
    'Nakhalpara',
    'Uttara',
    'Abdullahpur',
    'Bimanbandar',
    'Hazrat Shahjalal International Airport',
    'Nikunja-1',
    'Nikunja-2',
    'Khilkhet',
    'Kuril',
    'Dakshinkhan',
    'Uttarkhan',
    'Dumni',
    'Harirampur',
    'Dhaka Cantonment',
  ],
  'Dhaka South': [
    'Dhanmondi',
    'Kalabagan',
    'Nilkhet',
    'Segunbagicha',
    'Dhaka University',
    'Khilgaon',
    'Goran',
    'Bashabo',
    'Mugdapara',
    'Motijheel',
    'Shantinagar',
    'Hazaribagh',
    'Lalbagh',
    'Azimpur',
    'Islambag',
    'Boro Katara',
    'Bangshal',
    'Islampur',
    'Farashganj',
    'Maniknagar',
    'Dayaganj',
    'Wari',
    'Jatrabari',
    'Jurain',
    'Demra',
    'Dakshingaon',
    'Nasirabad',
    'Manda',
    'Sarulia',
    'Donia',
    'Matuail',
    'Shyampur',
  ],
} as const satisfies Record<string, readonly string[]>;

export type ZoneName = keyof typeof ZONE_AREAS;

export const ZONE_NAMES = Object.keys(ZONE_AREAS) as ZoneName[];

export function isZoneName(value: string): value is ZoneName {
  return (ZONE_NAMES as string[]).includes(value);
}

/** Case-insensitive lookup that returns the canonical keyword. */
export function canonicalArea(zoneName: string, area: string): string | null {
  if (!isZoneName(zoneName)) return null;
  const wanted = area.trim().toLowerCase();
  if (!wanted) return null;
  return ZONE_AREAS[zoneName].find((item) => item.toLowerCase() === wanted) ?? null;
}

export function areaBelongsToZone(zoneName: string, area: string): boolean {
  return canonicalArea(zoneName, area) !== null;
}

export function areasForZone(zoneName: string): readonly string[] {
  return isZoneName(zoneName) ? ZONE_AREAS[zoneName] : [];
}
