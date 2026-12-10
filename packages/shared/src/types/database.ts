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
  /** Fixed base location (Profile → Locations "Detect"). */
  base_latitude: number | null;
  base_longitude: number | null;
};

/** "Available now" live location; written only via the set_my_presence RPC. */
export type ConsultantPresenceRow = {
  consultant_id: string;
  available: boolean;
  latitude: number | null;
  longitude: number | null;
  updated_at: string;
  expires_at: string | null;
};

export type SavedConsultantRow = {
  clinic_id: string;
  consultant_id: string;
  created_at: string;
};

/** A specialist as a clinic sees them in search (search_consultants RPC). */
export type ConsultantSearchResult = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  specialty: string | null;
  qualifications: string | null;
  experience_years: number | null;
  consultation_modes: string[];
  current_city: string;
  /** Rounded km to the nearer of base / live point; null when matched by city only. */
  distance_km: number | null;
  available_now: boolean;
  /** Available now AND currently within their radius of this clinic. */
  nearby_now: boolean;
  is_saved: boolean;
};

/** Public specialist profile (get_consultant_public RPC). */
export type ConsultantPublicProfile = ConsultantSearchResult & {
  services: string[];
  bio: string | null;
  travel_radius_km: number | null;
};

export type ConsultationStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'completed';
export type ConsultationMode = 'online' | 'onsite';
export type PushPlatform = 'ios' | 'android';

/** A stored notification in the user's in-app inbox (newest first). */
export interface InboxNotification {
  id: number;
  /** e.g. `reaction.interested`, `consultation.new`, `account.verified`. */
  kind: string;
  title: string;
  body: string;
  /** `url` is an in-app path; `consultation_id` when about a case. */
  data: { url?: string; consultation_id?: string; [k: string]: unknown };
  created_at: string;
  read_at: string | null;
}
export type ReactionStatus = 'interested' | 'withdrawn' | 'selected' | 'filled';

/** An interested specialist on my open request (list_request_reactions). */
export type RequestReaction = ConsultantPublicProfile & {
  in_service_area: boolean;
  reaction_status: ReactionStatus;
  reacted_at: string;
};

export type ConsultationRequestRow = {
  id: string;
  clinic_id: string;
  consultant_id: string | null;
  is_open: boolean;
  specialty: string;
  treatment: string;
  description: string;
  preferred_at: string;
  mode: ConsultationMode;
  clinic_address: string;
  /** Private R2 object keys (cases/<clinic id>/...). */
  photo_keys: string[];
  xray_keys: string[];
  status: ConsultationStatus;
  created_at: string;
  updated_at: string;
  responded_at: string | null;
};

/** A consultation as either party sees it (list_my_consultations / list_open_requests / get_consultation). */
export type ConsultationView = Omit<ConsultationRequestRow, 'photo_keys' | 'xray_keys' | 'updated_at'> & {
  photo_count: number;
  xray_count: number;
  clinic_name: string | null;
  clinic_city: string | null;
  consultant_name: string | null;
  consultant_avatar: string | null;
  consultant_specialty: string | null;
  viewer_role: 'clinic' | 'consultant';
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
          | 'base_latitude'
          | 'base_longitude'
        > & {
          bio?: string | null;
          services?: string[];
          base_latitude?: number | null;
          base_longitude?: number | null;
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
      consultant_presence: {
        Row: ConsultantPresenceRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      saved_consultants: {
        Row: SavedConsultantRow;
        Insert: { clinic_id: string; consultant_id: string; created_at?: string };
        Update: never;
        Relationships: [];
      };
      consultation_requests: {
        Row: ConsultationRequestRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      consultation_dismissals: {
        Row: { request_id: string; consultant_id: string; created_at: string };
        Insert: never;
        Update: never;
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
    Functions: {
      search_consultants: {
        Args: {
          p_specialty?: string | null;
          p_query?: string | null;
          p_radius_km?: number | null;
          p_available_only?: boolean;
        };
        Returns: ConsultantSearchResult[];
      };
      get_consultant_public: {
        Args: { p_consultant_id: string };
        Returns: ConsultantPublicProfile[];
      };
      create_consultation_request: {
        Args: {
          p_specialty: string;
          p_treatment: string;
          p_description: string;
          p_preferred_at: string;
          p_mode: ConsultationMode;
          p_clinic_address: string;
          p_consultant_id?: string | null;
          p_photo_keys?: string[];
          p_xray_keys?: string[];
        };
        Returns: string;
      };
      list_my_consultations: { Args: Record<string, never>; Returns: ConsultationView[] };
      list_open_requests: { Args: Record<string, never>; Returns: ConsultationView[] };
      get_consultation: { Args: { p_id: string }; Returns: ConsultationView[] };
      respond_to_consultation: { Args: { p_id: string; p_accept: boolean }; Returns: ConsultationStatus };
      cancel_consultation: { Args: { p_id: string }; Returns: undefined };
      complete_consultation: { Args: { p_id: string }; Returns: undefined };
      react_to_request: { Args: { p_id: string }; Returns: ReactionStatus };
      withdraw_reaction: { Args: { p_id: string }; Returns: undefined };
      list_my_reactions: { Args: { p_id?: string | null }; Returns: MyReaction[] };
      list_request_reactions: { Args: { p_id: string }; Returns: RequestReaction[] };
      assign_consultant_to_request: { Args: { p_id: string; p_consultant_id: string }; Returns: undefined };
      register_push_token: { Args: { p_token: string; p_platform: PushPlatform }; Returns: undefined };
      unregister_push_token: { Args: { p_token: string }; Returns: undefined };
      list_my_notifications: {
        Args: { p_before?: number | null; p_limit?: number };
        Returns: InboxNotification[];
      };
      unread_notification_count: { Args: Record<string, never>; Returns: number };
      mark_notifications_read: { Args: { p_up_to: number }; Returns: undefined };
      set_my_presence: {
        Args: { p_available: boolean; p_latitude?: number | null; p_longitude?: number | null };
        Returns: ConsultantPresenceRow;
      };
    };
    Enums: {
      user_role: UserRole;
      verification_status: VerificationStatus;
      consultation_status: ConsultationStatus;
      consultation_mode: ConsultationMode;
      reaction_status: ReactionStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
}

/** My response to an open request, with the request's card fields (list_my_reactions). */
export type MyReaction = ConsultationView & {
  reaction_status: ReactionStatus;
  reacted_at: string;
};
