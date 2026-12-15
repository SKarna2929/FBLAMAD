import type { ColumnType, Generated } from 'kysely';

/** Database row types for Kysely. Mirrors migrations/001_init.sql. */

type Json = ColumnType<unknown, string, string>; // read parsed, write as JSON text (cast to jsonb in SQL)
type Timestamp = ColumnType<Date, string | undefined, string | null>;

export interface UsersTable {
  id: string;
  email: string;
  email_verified_at: ColumnType<Date | null, string | null | undefined, string | null>;
  password_hash: string | null;
  display_name: string;
  profile: Json;
  version: Generated<number>;
  updated_at_ms: number;
  created_at: Generated<Date>;
}

export interface IdentitiesTable {
  provider: 'google' | 'apple';
  subject: string;
  user_id: string;
}

export interface RefreshTokensTable {
  id: string;
  user_id: string;
  family_id: string;
  token_hash: string;
  expires_at_ms: number;
  absolute_expires_at_ms: number;
  rotated_at_ms: number | null;
  revoked_at_ms: number | null;
  created_at: Generated<Date>;
}

export interface OneTimeTokensTable {
  token_hash: string;
  user_id: string;
  purpose: 'verify_email' | 'reset_password';
  expires_at_ms: number;
  used_at_ms: number | null;
}

export interface TripsTable {
  id: string;
  organizer_id: string;
  invite_code: string;
  name: string;
  destination: string;
  start_date: ColumnType<string, string, string>;
  end_date: ColumnType<string, string, string>;
  data: Json;
  version: Generated<number>;
  updated_at_ms: number;
  deleted_at: Timestamp | null;
}

export interface MembershipsTable {
  trip_id: string;
  user_id: string;
  role: 'organizer' | 'traveler';
  status: 'active' | 'left' | 'removed';
  profile: Json;
  joined_at_ms: number;
  version: Generated<number>;
  updated_at_ms: number;
}

export interface ExpensesTable {
  trip_id: string;
  id: string;
  payer_id: string;
  description: string;
  amount_cents: number;
  spend_category: string | null;
  spent_on: ColumnType<string | null, string | null, string | null>;
  is_open: boolean;
  extra: Json;
  author_id: string;
  version: Generated<number>;
  updated_at_ms: number;
  deleted_at: Timestamp | null;
}

export interface ExpenseSplitsTable {
  trip_id: string;
  expense_id: string;
  user_id: string;
  cents: number;
}

export interface PaymentsTable {
  trip_id: string;
  id: string;
  from_user_id: string;
  to_user_id: string;
  amount_cents: number;
  created_at_ms: number;
  author_id: string;
  version: Generated<number>;
  updated_at_ms: number;
  deleted_at: Timestamp | null;
}

export interface DocumentsTable {
  trip_id: string;
  collection: string;
  id: string;
  data: Json;
  author_id: string;
  version: Generated<number>;
  updated_at_ms: number;
  deleted_at: Timestamp | null;
}

export interface DocumentHistoryTable {
  trip_id: string;
  path: string;
  version: number;
  data: Json;
  created_at: Generated<Date>;
}

export interface ChangesTable {
  seq: Generated<number>;
  trip_id: string | null;
  user_id: string | null;
  path: string;
  version: number;
  deleted: Generated<boolean>;
  created_at: Generated<Date>;
}

export interface IdempotencyKeysTable {
  op_id: string;
  user_id: string;
  result: Json;
  created_at: Generated<Date>;
}

export interface AuditLogTable {
  id: Generated<number>;
  actor_id: string | null;
  trip_id: string | null;
  action: string;
  detail: ColumnType<unknown, string | null, string | null>;
  at: Generated<Date>;
}

export interface DB {
  users: UsersTable;
  identities: IdentitiesTable;
  refresh_tokens: RefreshTokensTable;
  one_time_tokens: OneTimeTokensTable;
  trips: TripsTable;
  memberships: MembershipsTable;
  expenses: ExpensesTable;
  expense_splits: ExpenseSplitsTable;
  payments: PaymentsTable;
  documents: DocumentsTable;
  document_history: DocumentHistoryTable;
  changes: ChangesTable;
  idempotency_keys: IdempotencyKeysTable;
  audit_log: AuditLogTable;
}
