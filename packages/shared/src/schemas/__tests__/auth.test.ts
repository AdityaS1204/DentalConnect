import {
  clinicRegistrationSchema,
  consultantRegistrationSchema,
  loginSchema,
} from '../auth';

const validClinic = {
  clinicName: 'Smile Dental Care',
  ownerDentistName: 'Dr. Asha Rao',
  email: 'clinic@example.com',
  mobile: '9876543210',
  password: 'supersecret',
  confirmPassword: 'supersecret',
  address: '12 MG Road',
  city: 'Bengaluru',
  state: 'Karnataka',
  pin: '560001',
  registrationId: 'KA-BLR-10293',
};

describe('clinicRegistrationSchema', () => {
  it('accepts a fully valid clinic payload', () => {
    expect(clinicRegistrationSchema.safeParse(validClinic).success).toBe(true);
  });

  it('rejects mismatched password / confirmPassword on confirmPassword', () => {
    const result = clinicRegistrationSchema.safeParse({
      ...validClinic,
      confirmPassword: 'different',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path.join('.') === 'confirmPassword')).toBe(true);
    }
  });

  it('rejects a 5-digit PIN', () => {
    expect(clinicRegistrationSchema.safeParse({ ...validClinic, pin: '56001' }).success).toBe(false);
  });

  it('rejects a mobile number not starting 6-9 / not 10 digits', () => {
    expect(clinicRegistrationSchema.safeParse({ ...validClinic, mobile: '1234567890' }).success).toBe(
      false,
    );
    expect(clinicRegistrationSchema.safeParse({ ...validClinic, mobile: '98765' }).success).toBe(
      false,
    );
  });

  it('rejects an unknown state', () => {
    expect(
      clinicRegistrationSchema.safeParse({ ...validClinic, state: 'Atlantis' }).success,
    ).toBe(false);
  });

  it('requires a clinic registration ID', () => {
    const { registrationId, ...withoutId } = validClinic;
    void registrationId;
    expect(clinicRegistrationSchema.safeParse(withoutId).success).toBe(false);
  });

  it('treats equipment/chairs as optional and accepts valid values', () => {
    const parsed = clinicRegistrationSchema.safeParse(validClinic);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.equipment).toBeUndefined();

    expect(
      clinicRegistrationSchema.safeParse({
        ...validClinic,
        numChairs: '3',
        equipment: ['RVG X-ray', 'Endomotor'],
      }).success,
    ).toBe(true);
  });

  it('rejects an unknown equipment value', () => {
    expect(
      clinicRegistrationSchema.safeParse({ ...validClinic, equipment: ['Laser'] }).success,
    ).toBe(false);
  });
});

describe('consultantRegistrationSchema', () => {
  const validConsultant = {
    fullName: 'Dr. Ravi Menon',
    email: 'ravi@example.com',
    mobile: '9123456780',
    password: 'supersecret',
    confirmPassword: 'supersecret',
    currentCity: 'Chennai',
    specialty: 'Endodontist',
    qualifications: 'BDS, MDS',
    experienceYears: '8',
    consultationModes: ['Online case consultation'],
    dciRegistrationNo: 'A-24891',
  };

  it('accepts a valid consultant payload (dob/gender/radius optional)', () => {
    expect(consultantRegistrationSchema.safeParse(validConsultant).success).toBe(true);
  });

  it('rejects an invalid gender', () => {
    expect(
      consultantRegistrationSchema.safeParse({ ...validConsultant, gender: 'unknown' }).success,
    ).toBe(false);
  });

  it('requires a known specialty', () => {
    const { specialty, ...withoutSpecialty } = validConsultant;
    void specialty;
    expect(consultantRegistrationSchema.safeParse(withoutSpecialty).success).toBe(false);
    expect(
      consultantRegistrationSchema.safeParse({ ...validConsultant, specialty: 'Dentist' }).success,
    ).toBe(false);
  });

  it('requires at least one consultation mode', () => {
    expect(
      consultantRegistrationSchema.safeParse({ ...validConsultant, consultationModes: [] }).success,
    ).toBe(false);
  });

  it('rejects a non-numeric experience value and a missing DCI number', () => {
    expect(
      consultantRegistrationSchema.safeParse({ ...validConsultant, experienceYears: 'eight' })
        .success,
    ).toBe(false);
    expect(
      consultantRegistrationSchema.safeParse({ ...validConsultant, dciRegistrationNo: '' }).success,
    ).toBe(false);
  });

  it('accepts an optional travel radius', () => {
    expect(
      consultantRegistrationSchema.safeParse({ ...validConsultant, travelRadiusKm: '20' }).success,
    ).toBe(true);
    expect(
      consultantRegistrationSchema.safeParse({ ...validConsultant, travelRadiusKm: '99' }).success,
    ).toBe(false);
  });
});

describe('loginSchema', () => {
  it('requires a valid email and a non-empty password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.com', password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.com', password: '' }).success).toBe(false);
  });
});
