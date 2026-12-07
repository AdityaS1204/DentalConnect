import { describe, expect, it } from '@jest/globals';
import { toErrorMessage } from '../error-message';

describe('toErrorMessage', () => {
  it('uses Error.message', () => {
    expect(toErrorMessage(new Error('boom'), 'fallback')).toBe('boom');
  });

  it('uses the message of a plain-object error (Supabase PostgrestError)', () => {
    const pgError = {
      code: '42703',
      details: null,
      hint: null,
      message: 'column clinic_profiles.certificate_key does not exist',
    };
    expect(toErrorMessage(pgError, 'fallback')).toBe(
      'column clinic_profiles.certificate_key does not exist',
    );
  });

  it('falls back for values without a usable message', () => {
    expect(toErrorMessage(undefined, 'fallback')).toBe('fallback');
    expect(toErrorMessage({ message: '' }, 'fallback')).toBe('fallback');
    expect(toErrorMessage(42, 'fallback')).toBe('fallback');
  });
});
