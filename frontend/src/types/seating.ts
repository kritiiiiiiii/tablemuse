export type AttendanceStatus = "confirmed" | "pending" | "declined";
export type TableZone = "VIP" | "Warm" | "Sheltered" | "Standard";

export interface ConstraintsPayload {
  together: string[][];
  separate: string[][];
  preferred_zones: Record<string, TableZone[]>;
}

export interface EventItem {
  event_id: string;
  event_name: string;
  venue_name: string;
  event_date: string;
  total_guests: number;
  constraints: ConstraintsPayload;
  active_arrangement_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventCreatePayload {
  event_id?: string;
  event_name: string;
  venue_name: string;
  event_date: string;
  constraints?: ConstraintsPayload;
}

export interface EventUpdatePayload {
  event_name?: string;
  venue_name?: string;
  event_date?: string;
  constraints?: ConstraintsPayload;
}

export interface GuestItem {
  guest_id: string;
  event_id: string;
  name: string;
  group_id: string;
  relationship: string;
  is_elderly: boolean;
  wheelchair_accessible: boolean;
  vip_status: boolean;
  dietary_notes: string;
  attendance_status: AttendanceStatus;
}

export interface GuestCreatePayload {
  guest_id?: string;
  name: string;
  group_id?: string;
  relationship?: string;
  is_elderly?: boolean;
  wheelchair_accessible?: boolean;
  vip_status?: boolean;
  dietary_notes?: string;
  attendance_status?: AttendanceStatus;
}

export interface GuestUpdatePayload {
  name?: string;
  group_id?: string;
  relationship?: string;
  is_elderly?: boolean;
  wheelchair_accessible?: boolean;
  vip_status?: boolean;
  dietary_notes?: string;
  attendance_status?: AttendanceStatus;
}

export interface CsvImportError {
  row_number: number;
  guest_id?: string | null;
  field?: string | null;
  message: string;
}

export interface CsvImportResult {
  imported_count: number;
  guests: GuestItem[];
  errors: CsvImportError[];
}

export interface TableItem {
  table_id: string;
  event_id: string;
  table_name: string;
  capacity: number;
  zone: TableZone;
  is_accessible: boolean;
  location_x: number;
  location_y: number;
}

export interface TableCreatePayload {
  table_id?: string;
  table_name: string;
  capacity: number;
  zone: TableZone;
  is_accessible: boolean;
  location_x: number;
  location_y: number;
}

export interface TableUpdatePayload {
  table_name?: string;
  capacity?: number;
  zone?: TableZone;
  is_accessible?: boolean;
  location_x?: number;
  location_y?: number;
}

export interface ScoringWeightsInput {
  elderly_comfort: number;
  vip_zone: number;
  family_proximity: number;
  preferred_zone: number;
  table_utilization: number;
}

export interface ViolationDetail {
  rule: string;
  message: string;
  guest_ids: string[];
  table_id: string | null;
}

export interface ValidationReport {
  is_valid: boolean;
  total_guests: number;
  confirmed_guests: number;
  assigned_guests: number;
  unassigned_guests: number;
  total_tables: number;
  total_capacity: number;
  occupied_seats: number;
  available_seats: number;
  constraint_violations: number;
  preference_score: number;
  violations: ViolationDetail[];
  unassigned_guest_ids: string[];
  score_breakdown: Record<string, number>;
}

export interface AssignmentItem {
  assignment_id: string;
  event_id: string;
  arrangement_id: string;
  guest_id: string;
  table_id: string;
  assigned_at: string;
}

export interface ArrangementItem {
  arrangement_id: string;
  event_id: string;
  version: number;
  status: "valid" | "invalid";
  preference_score: number;
  total_guests: number;
  assigned_guests: number;
  unassigned_guests: number;
  constraint_violations: number;
  tables_used: number;
  created_at: string;
  updated_at: string;
  validation_summary: Record<string, unknown>;
}

export interface GenerateResponse {
  status: "success";
  arrangement_id: string;
  version: number;
  total_guests: number;
  assigned_guests: number;
  unassigned_guests: number;
  constraint_violations: number;
  preference_score: number;
  tables_used: number;
  assignments: AssignmentItem[];
  validation: ValidationReport;
}

export interface ArrangementDetailResponse {
  arrangement: ArrangementItem;
  assignments: AssignmentItem[];
}
