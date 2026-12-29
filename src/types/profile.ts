export type UserRole = "attendee" | "volunteer" | "admin";

export interface UserProfile {
  id: string;
  email: string;
  role: UserRole;
  full_name: string;
  age: number;
  blood_group: string;
  medical_condition: string;
  emergency_contact: string | null;
  photo_url: string | null;
  college: string | null;
  why_attend: string | null;
  qr_token: string;
  checked_in: boolean;
  checked_in_at: string | null;
  checked_in_by: string | null;
  created_at: string;
}

export interface CheckInResult {
  status: "checked_in" | "already_checked_in" | "not_found" | "unauthorized";
  message: string;
  profile?: UserProfile;
}
