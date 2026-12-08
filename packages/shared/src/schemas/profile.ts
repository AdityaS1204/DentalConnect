import { z } from 'zod';
import type { ClinicProfileRow, ConsultantProfileRow } from '../types/database';
import {
  CLINIC_CHAIR_OPTIONS,
  CLINIC_EQUIPMENT_OPTIONS,
  CONSULTANT_SPECIALTY_OPTIONS,
  CONSULTANT_TRAVEL_RADIUS_OPTIONS,
  CONSULTATION_MODE_OPTIONS,
  genderSchema,
  indianStateSchema,
  pinSchema,
} from './auth';

// ---------------------------------------------------------------------------
// Profile tab edit forms ("Profile & Verification"). One schema per section so
// users can complete their profile in steps after onboarding. Verification
// fields (DCI no., clinic registration ID, documents) are NOT editable here —
// changing them would bypass admin review.
// ---------------------------------------------------------------------------

export const BIO_MAX_LENGTH = 500;

export const CONSULTANT_SERVICE_OPTIONS = [
  'Root canal treatment',
  'Re-RCT',
  'Implants',
  'Flap surgery',
  'Gum grafting',
  'Extractions & impactions',
  'Crown & bridge',
  'Dentures',
  'Braces',
  'Clear aligners',
] as const;

export const GENDER_OPTIONS = genderSchema.options;
export const GENDER_LABELS: Record<(typeof GENDER_OPTIONS)[number], string> = {
  male: 'Male',
  female: 'Female',
  other: 'Other',
  prefer_not_to_say: 'Prefer not to say',
};

const optionalText = z.string().trim().max(BIO_MAX_LENGTH, `Keep it under ${BIO_MAX_LENGTH} characters`);

// --- Consultant --------------------------------------------------------------

export const consultantProfessionalSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required'),
  qualifications: z.string().trim().min(1, 'Qualifications are required'),
  experienceYears: z.string().trim().regex(/^\d{1,2}$/, 'Enter years of experience'),
  gender: genderSchema.optional(),
});
export type ConsultantProfessional = z.infer<typeof consultantProfessionalSchema>;

export const consultantServicesSchema = z.object({
  specialty: z.enum(CONSULTANT_SPECIALTY_OPTIONS, {
    errorMap: () => ({ message: 'Select your specialty' }),
  }),
  consultationModes: z
    .array(z.enum(CONSULTATION_MODE_OPTIONS))
    .min(1, 'Select at least one consultation mode'),
  services: z.array(z.enum(CONSULTANT_SERVICE_OPTIONS)),
});
export type ConsultantServices = z.infer<typeof consultantServicesSchema>;

export const consultantLocationSchema = z.object({
  currentCity: z.string().trim().min(1, 'Base city is required'),
  travelRadiusKm: z.enum(CONSULTANT_TRAVEL_RADIUS_OPTIONS).optional(),
  // Base coordinates from "Detect my base city"; drives distance-based discovery.
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});
export type ConsultantLocation = z.infer<typeof consultantLocationSchema>;

export const aboutSchema = z.object({ about: optionalText });
export type AboutInput = z.infer<typeof aboutSchema>;

export type ConsultantEditablePatch = Partial<
  Pick<
    ConsultantProfileRow,
    | 'gender'
    | 'current_city'
    | 'specialty'
    | 'qualifications'
    | 'experience_years'
    | 'consultation_modes'
    | 'travel_radius_km'
    | 'bio'
    | 'services'
    | 'base_latitude'
    | 'base_longitude'
  >
>;

/** Professional form → { profile full_name, consultant_profiles patch }. */
export function consultantProfessionalToPatch(v: ConsultantProfessional): {
  fullName: string;
  patch: ConsultantEditablePatch;
} {
  return {
    fullName: v.fullName.trim(),
    patch: {
      qualifications: v.qualifications.trim(),
      experience_years: Number(v.experienceYears),
      gender: v.gender ?? null,
    },
  };
}

export function consultantServicesToPatch(v: ConsultantServices): ConsultantEditablePatch {
  return { specialty: v.specialty, consultation_modes: v.consultationModes, services: v.services };
}

export function consultantLocationToPatch(v: ConsultantLocation): ConsultantEditablePatch {
  const patch: ConsultantEditablePatch = {
    current_city: v.currentCity.trim(),
    travel_radius_km: v.travelRadiusKm ? Number(v.travelRadiusKm) : null,
  };
  // Only overwrite the base point when the user re-detected their location.
  if (v.latitude != null && v.longitude != null) {
    patch.base_latitude = v.latitude;
    patch.base_longitude = v.longitude;
  }
  return patch;
}

// --- Clinic -----------------------------------------------------------------

export const clinicDetailsSchema = z.object({
  clinicName: z.string().trim().min(1, 'Clinic name is required'),
  ownerDentistName: z.string().trim().min(1, 'Owner / primary dentist name is required'),
  numChairs: z.enum(CLINIC_CHAIR_OPTIONS).optional(),
});
export type ClinicDetails = z.infer<typeof clinicDetailsSchema>;

export const clinicEquipmentSchema = z.object({
  equipment: z.array(z.enum(CLINIC_EQUIPMENT_OPTIONS)),
});
export type ClinicEquipment = z.infer<typeof clinicEquipmentSchema>;

export const clinicLocationSchema = z.object({
  address: z.string().trim().min(1, 'Clinic address is required'),
  city: z.string().trim().min(1, 'City is required'),
  state: indianStateSchema,
  pin: pinSchema,
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});
export type ClinicLocation = z.infer<typeof clinicLocationSchema>;

export type ClinicEditablePatch = Partial<
  Pick<
    ClinicProfileRow,
    | 'clinic_name'
    | 'owner_dentist_name'
    | 'num_chairs'
    | 'equipment'
    | 'address'
    | 'city'
    | 'state'
    | 'pin'
    | 'latitude'
    | 'longitude'
    | 'about'
  >
>;

export function clinicDetailsToPatch(v: ClinicDetails): ClinicEditablePatch {
  return {
    clinic_name: v.clinicName.trim(),
    owner_dentist_name: v.ownerDentistName.trim(),
    num_chairs: v.numChairs ?? null,
  };
}

export function clinicLocationToPatch(v: ClinicLocation): ClinicEditablePatch {
  const patch: ClinicEditablePatch = {
    address: v.address.trim(),
    city: v.city.trim(),
    state: v.state,
    pin: v.pin.trim(),
  };
  // Only overwrite coordinates when the user re-detected their location.
  if (v.latitude != null && v.longitude != null) {
    patch.latitude = v.latitude;
    patch.longitude = v.longitude;
  }
  return patch;
}

/** Empty / whitespace "about" text is stored as NULL. */
export function aboutToValue(v: AboutInput): string | null {
  const text = v.about.trim();
  return text.length ? text : null;
}
