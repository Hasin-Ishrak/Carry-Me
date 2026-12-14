/**
 * Keyword-only delivery areas, mirrored from the API contract. Suggestions are
 * filtered by the selected zone; no descriptions are shown anywhere.
 */
export const ZONE_AREAS: Record<string, readonly string[]> = {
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
};

export function areasForZone(zoneName: string | null | undefined): readonly string[] {
  if (!zoneName) return [];
  return ZONE_AREAS[zoneName] ?? [];
}

/** Prefix-first keyword search used by the area suggestion inputs. */
export function suggestAreas(
  zoneName: string | null | undefined,
  query: string,
  limit = 10,
): string[] {
  const list = areasForZone(zoneName);
  const needle = query.trim().toLowerCase();
  if (!needle) return list.slice(0, limit);

  const starts = list.filter((area) => area.toLowerCase().startsWith(needle));
  const contains = list.filter(
    (area) => !starts.includes(area) && area.toLowerCase().includes(needle),
  );
  return [...starts, ...contains].slice(0, limit);
}

export function isKnownArea(zoneName: string | null | undefined, area: string): boolean {
  return areasForZone(zoneName).some(
    (item) => item.toLowerCase() === area.trim().toLowerCase(),
  );
}
