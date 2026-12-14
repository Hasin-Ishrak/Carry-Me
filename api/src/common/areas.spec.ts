import {
  canonicalArea,
  areaBelongsToZone,
  areasForZone,
  ZONE_AREAS,
} from './areas';

describe('delivery areas', () => {
  it('lists keyword-only areas for both Dhaka zones', () => {
    expect(areasForZone('Dhaka North').length).toBeGreaterThan(40);
    expect(areasForZone('Dhaka South').length).toBeGreaterThan(25);
    expect(Object.keys(ZONE_AREAS)).toEqual(['Dhaka North', 'Dhaka South']);
  });

  it('resolves a canonical keyword case-insensitively', () => {
    expect(canonicalArea('Dhaka North', 'mirpur')).toBe('Mirpur');
    expect(canonicalArea('Dhaka South', 'DHANMONDI')).toBe('Dhanmondi');
  });

  it('rejects a south area in a north zone and unknown keywords', () => {
    expect(areaBelongsToZone('Dhaka North', 'Jatrabari')).toBe(false);
    expect(areaBelongsToZone('Dhaka South', 'Jatrabari')).toBe(true);
    expect(areaBelongsToZone('Dhaka North', 'Atlantis')).toBe(false);
    expect(canonicalArea('Unknown zone', 'Mirpur')).toBeNull();
  });

  it('contains no duplicate keywords inside a zone', () => {
    for (const areas of Object.values(ZONE_AREAS)) {
      expect(new Set(areas).size).toBe(areas.length);
    }
  });
});
