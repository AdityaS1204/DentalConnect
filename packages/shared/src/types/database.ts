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
  /** Public URL of the profile photo in the `avatars` bucket. */
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
};

export type AdminRow = {
  user_id: string;
  created_at: string;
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
  about: string | null;
};

export type ConsultantProfileRow = {
  profile_id: string;
  dob: string | null;
  gender: string | null;
  current_city: string;
  specialty: string | null;
  qualifications: string | null;
  experience_years: number | null;
  consultation_modes: string[];
  travel_radius_km: number | null;
  dci_registration_no: string | null;
  // R2 object keys of verification docs (bucket stays private).
  dci_doc_key: string | null;
  mds_doc_key: string | null;
  bio: string | null;
  services: string[];
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Omit<ProfileRow, 'status' | 'avatar_url' | 'created_at' | 'updated_at'> & {
          status?: VerificationStatus;
          avatar_url?: string | null;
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
          'num_chairs' | 'equipment' | 'registration_id' | 'certificate_key' | 'latitude' | 'longitude' | 'about'
        > & {
          about?: string | null;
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
        // All extended fields are nullable / defaulted, so optional on insert.
        Insert: Omit<
          ConsultantProfileRow,
          | 'dob'
          | 'gender'
          | 'specialty'
          | 'qualifications'
          | 'experience_years'
          | 'consultation_modes'
          | 'travel_radius_km'
          | 'dci_registration_no'
          | 'dci_doc_key'
          | 'mds_doc_key'
          | 'bio'
          | 'services'
        > & {
          bio?: string | null;
          services?: string[];
          dob?: string | null;
          gender?: string | null;
          specialty?: string | null;
          qualifications?: string | null;
          experience_years?: number | null;
          consultation_modes?: string[];
          travel_radius_km?: number | null;
          dci_registration_no?: string | null;
          dci_doc_key?: string | null;
          mds_doc_key?: string | null;
        };
        Update: Partial<ConsultantProfileRow>;
        Relationships: [];
      };
      admins: {
        Row: AdminRow;
        Insert: Omit<AdminRow, 'created_at'> & { created_at?: string };
        Update: Partial<AdminRow>;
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
