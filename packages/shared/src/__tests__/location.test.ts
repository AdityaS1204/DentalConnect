import { mapGeocodeToLocationFields } from '../location';

describe('mapGeocodeToLocationFields', () => {
  it('maps a full Indian reverse-geocode result to form fields', () => {
    const result = mapGeocodeToLocationFields({
      name: '12',
      streetNumber: null,
      street: 'FC Road',
      district: 'Shivajinagar',
      subregion: 'Pune',
      city: 'Pune',
      region: 'Maharashtra',
      postalCode: '411005',
    });
    expect(result).toEqual({
      address: '12, FC Road, Shivajinagar',
      city: 'Pune',
      state: 'Maharashtra',
      pin: '411005',
    });
  });

  it('drops the state when the region is not an exact Indian state match', () => {
    const result = mapGeocodeToLocationFields({
      street: 'MG Road',
      city: 'Bengaluru',
      region: 'Karnataka State', // not an exact enum match
      postalCode: '560001',
    });
    expect(result.state).toBeUndefined();
    expect(result.city).toBe('Bengaluru');
    expect(result.pin).toBe('560001');
  });

  it('falls back to subregion/district for city and dedupes address parts', () => {
    const result = mapGeocodeToLocationFields({
      name: 'FC Road',
      street: 'FC Road',
      district: 'Shivajinagar',
      subregion: 'Pune',
      city: null,
      region: 'Maharashtra',
      postalCode: null,
    });
    expect(result.city).toBe('Pune');
    expect(result.address).toBe('FC Road, Shivajinagar');
    expect(result.pin).toBe('');
  });

  it('returns empty fields for a null result', () => {
    expect(mapGeocodeToLocationFields(null)).toEqual({ address: '', city: '', pin: '' });
  });
});
