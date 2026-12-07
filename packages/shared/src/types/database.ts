// Hand-written to mirror supabase/migrations/20261203120000_auth_foundation.sql.
// Replace with `supabase gen types typescript` output once the project is
// provisioned (keep the same file path so imports don't change).

export type UserRole = 'clinic' | 'consultant';

export type VerificationStatus = 'incomplete' | 'pending' | 'verified' | 'rejected';

// NOTE: these are `type` aliases, not `interface`s, on purpose. Supabase's
// GenericTable constrains Row/Insert/Update to `Record<string, unknown>`, and
// a TS `interface` is not assignable to that (interfaces have no implicit index
// signature), which would collapse the schema to `never`. Type aliases are.
export type ProfileRow = {
  id: string;
  role: UserRole;
  full_name: string;
  mobile: string;
  status: VerificationStatus;
  created_at: string;
  updated_at: string;
};

export type ClinicProfileRow = {
  profile_id: string;
  clinic_name: string;
  owner_dentist_name: string;
  address: string;
  city: string;
  state: string;
  pin: string;
  num_chairs: string | null;
  equipment: string[];
  registration_id: string | null;
  certificate_key: string | null;
  latitude: number | null;
  longitude: number | null;
};

export type ConsultantProfileRow = {
  profile_id: string;
  dob: string | null;
  gender: string | null;
  current_city: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Omit<ProfileRow, 'status' | 'created_at' | 'updated_at'> & {
          status?: VerificationStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<ProfileRow>;
        Relationships: [];
      };
      clinic_profiles: {
        Row: ClinicProfileRow;
        // num_chairs/registration_id/certificate_key/lat/lng are nullable and
        // equipment has a DB default, so all are optional on insert.
        Insert: Omit<
          ClinicProfileRow,
          'num_chairs' | 'equipment' | 'registration_id' | 'certificate_key' | 'latitude' | 'longitude'
        > & {
          num_chairs?: string | null;
          equipment?: string[];
          registration_id?: string | null;
          certificate_key?: string | null;
          latitude?: number | null;
          longitude?: number | null;
        };
        Update: Partial<ClinicProfileRow>;
        Relationships: [];
      };
      consultant_profiles: {
        Row: ConsultantProfileRow;
        Insert: Omit<ConsultantProfileRow, 'dob' | 'gender'> & {
          dob?: string | null;
          gender?: string | null;
        };
        Update: Partial<ConsultantProfileRow>;
        Relationships: [];
      };
    };
    // Empty maps must be `{ [_ in never]: never }`, NOT `Record<string, never>`:
    // the latter's string index signature collapses `Tables & Views` to `never`.
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: {
      user_role: UserRole;
      verification_status: VerificationStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
}
