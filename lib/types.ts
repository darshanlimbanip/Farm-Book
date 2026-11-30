export type Locale = "gu" | "en";

export type AttendanceStatus = "present" | "absent" | "half_day";

export type ExpenseCategory =
  | "fuel"
  | "fertilizer"
  | "seeds"
  | "equipment"
  | "labor_other"
  | "misc";

export type MembershipRole = "owner" | "manager" | "accountant";

export interface Owner {
  id: string;
  phone: string | null;
  email?: string | null;
  name: string | null;
  preferred_language: Locale;
  pin_hash: string | null;
  created_at: string;
  default_farm_id?: string | null;
}

export interface Membership {
  id: string;
  user_id: string;
  business_id: string;
  role: MembershipRole;
  status: "active" | "invited" | "revoked";
  created_at: string;
}

export interface Farm {
  id: string;
  owner_id: string;
  name: string;
  location_text: string;
  acres: number;
  created_at: string;
  is_archived?: boolean;
  archived_at?: string | null;
}

export interface LabourCategory {
  id: string;
  owner_id: string;
  name: string;
  is_archived: boolean;
  created_at: string;
}

export interface Worker {
  id: string;
  owner_id: string;
  name: string;
  phone: string | null;
  photo_url: string | null;
  daily_wage: number;
  is_active: boolean;
  created_at: string;
  labour_category_id?: string | null;
  opening_balance?: number;
  opening_balance_direction?: "we_owe" | "worker_owes";
  opening_balance_date?: string | null;
}

export interface WorkerFarmAssignment {
  id: string;
  worker_id: string;
  farm_id: string;
}

export interface Attendance {
  id: string;
  worker_id: string;
  farm_id: string;
  date: string;
  status: AttendanceStatus;
  created_at: string;
  wage_rate?: number | null;
}

export interface Advance {
  id: string;
  worker_id: string;
  date: string;
  amount: number;
  note: string | null;
  created_at: string;
}

export interface Expense {
  id: string;
  owner_id: string;
  farm_id: string | null;
  date: string;
  category: ExpenseCategory;
  amount: number;
  note: string | null;
  photo_url: string | null;
  created_at: string;
}

export interface Income {
  id: string;
  owner_id: string;
  farm_id: string | null;
  date: string;
  source_text: string;
  amount: number;
  note: string | null;
  created_at: string;
}

export interface Account {
  id: string;
  owner_id: string;
  name: string;
  opening_balance: number;
  opening_date: string;
  is_archived: boolean;
  is_legacy_unassigned?: boolean;
}

export interface FinancialCategory {
  id: string;
  owner_id: string;
  kind: "income" | "expense";
  name: string;
  is_archived: boolean;
}

export interface WorkerWithFarms extends Worker {
  farms: Farm[];
}

export interface SettlementSummary {
  workerId: string;
  workerName: string;
  daysWorked: number;
  gross: number;
  advancesTotal: number;
  balanceDue: number;
}

export type OfflineActionType =
  | "attendance"
  | "fertiliser"
  | "farm"
  | "worker"
  | "worker_farm_assignment";

export interface OfflineQueueItem {
  id: string;
  type: OfflineActionType;
  action: "create" | "update" | "delete";
  payload: Record<string, unknown>;
  createdAt: number;
  retries: number;
  operationId?: string;
  userId?: string;
  businessId?: string;
  quarantined?: boolean;
}
