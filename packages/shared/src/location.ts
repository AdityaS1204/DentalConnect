import { INDIAN_STATES } from './schemas/auth';

type IndianState = (typeof INDIAN_STATES)[number];

/**
 * Subset of `expo-location`'s `LocationGeocodedAddress` we rely on. Declared
 * here (not imported) so this package stays free of the native dependency and
 * the mapping stays unit-testable.
 */
export interface ReverseGeocodeAddress {
  name?: string | null;
  street?: string | null;
  streetNumber?: string | null;
  district?: string | null;
  subregion?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
}

export interface ResolvedLocationFields {
  address: string;
  city: string;
  /** Only set when the geocoder's region exactly matches an Indian state. */
  state?: IndianState;
  pin: string;
}

function isIndianState(value: string | null | undefined): value is IndianState {
  return !!value && (INDIAN_STATES as readonly string[]).includes(value);
}

/** Joins address parts, dropping empties and case-insensitive duplicates. */
function joinAddressParts(parts: (string | null | undefined)[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const trimmed = part?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out.join(', ');
}

/**
 * Maps a reverse-geocode result to the clinic/consultant location form fields,
 * so a user can skip manual entry. `state` is left undefined when the geocoder's
 * region does not exactly match one of {@link INDIAN_STATES} (the dropdown is an
 * enum), letting the UI keep the user's prior selection.
 */
export function mapGeocodeToLocationFields(
  address: ReverseGeocodeAddress | null | undefined,
): ResolvedLocationFields {
  if (!address) {
    return { address: '', city: '', pin: '' };
  }
  return {
    address: joinAddressParts([
      address.name,
      address.streetNumber,
      address.street,
      address.district,
    ]),
    city: (address.city ?? address.subregion ?? address.district ?? '').trim(),
    state: isIndianState(address.region) ? address.region : undefined,
    pin: (address.postalCode ?? '').trim(),
  };
}
