import { z } from 'zod';

// ---------------------------------------------------------------------------
// Shared field schemas — the single source of validation truth, reused by the
// mobile app, the (future) admin panel, and edge functions.
// ---------------------------------------------------------------------------

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Email is required')
  .email('Enter a valid email address');

// Indian mobile numbers: 10 digits starting 6-9.
export const mobileSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters');

// Indian PIN code: exactly 6 digits, not starting with 0.
export const pinSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code');

export const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa',
  'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland',
  'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir',
  'Ladakh', 'Lakshadweep', 'Puducherry',
] as const;

export const indianStateSchema = z.enum(INDIAN_STATES, {
  errorMap: () => ({ message: 'Select a state' }),
});

export const genderSchema = z.enum(['male', 'female', 'other', 'prefer_not_to_say']);

export const CLINIC_CHAIR_OPTIONS = ['1', '2', '3', '4+'] as const;
export const CLINIC_EQUIPMENT_OPTIONS = [
  'RVG X-ray',
  'Endomotor',
  'CBCT',
  'Physiodispenser',
] as const;

export const CONSULTANT_SPECIALTY_OPTIONS = [
  'Endodontist',
  'Periodontist',
  'Oral & Maxillofacial Surgeon',
  'Prosthodontist',
  'Orthodontist',
] as const;

export const CONSULTATION_MODE_OPTIONS = [
  'Online case consultation',
  'On-site clinic visit',
] as const;

export const CONSULTANT_TRAVEL_RADIUS_OPTIONS = ['10', '20', '35'] as const;

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export type LoginInput = z.infer<typeof loginSchema>;

// ---------------------------------------------------------------------------
// Clinic registration
// ---------------------------------------------------------------------------

export const clinicRegistrationSchema = z
  .object({
    clinicName: z.string().trim().min(1, 'Clinic name is required'),
    ownerDentistName: z.string().trim().min(1, "Owner / primary dentist name is required"),
    email: emailSchema,
    mobile: mobileSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    address: z.string().trim().min(1, 'Clinic address is required'),
    city: z.string().trim().min(1, 'City is required'),
    state: indianStateSchema,
    pin: pinSchema,
    numChairs: z.enum(CLINIC_CHAIR_OPTIONS).optional(),
    equipment: z.array(z.enum(CLINIC_EQUIPMENT_OPTIONS)).optional(),
    registrationId: z.string().trim().min(1, 'Clinic registration ID is required'),
    // Captured from live-location autofill; not user-entered.
    latitude: z.number().optional(),
    longitude: z.number().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type ClinicRegistration = z.infer<typeof clinicRegistrationSchema>;

// ---------------------------------------------------------------------------
// Consultant registration
// ---------------------------------------------------------------------------

export const consultantRegistrationSchema = z
  .object({
    fullName: z.string().trim().min(1, 'Full name is required'),
    email: emailSchema,
    mobile: mobileSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    dob: z.string().optional(), // ISO date string (YYYY-MM-DD); optional
    gender: genderSchema.optional(),
    currentCity: z.string().trim().min(1, 'Current city is required'),
    specialty: z.enum(CONSULTANT_SPECIALTY_OPTIONS, {
      errorMap: () => ({ message: 'Select your specialty' }),
    }),
    qualifications: z.string().trim().min(1, 'Qualifications are required'),
    experienceYears: z.string().trim().regex(/^\d{1,2}$/, 'Enter years of experience'),
    consultationModes: z
      .array(z.enum(CONSULTATION_MODE_OPTIONS))
      .min(1, 'Select at least one consultation mode'),
    travelRadiusKm: z.enum(CONSULTANT_TRAVEL_RADIUS_OPTIONS).optional(),
    dciRegistrationNo: z.string().trim().min(1, 'DCI registration number is required'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type ConsultantRegistration = z.infer<typeof consultantRegistrationSchema>;
