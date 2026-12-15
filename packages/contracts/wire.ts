/**
 * The wire contract between the app and the API — plain TypeScript types with no dependencies, so
 * both sides can import them. The server validates every request against Zod schemas that are
 * compile-time checked to match these types exactly (server/src/http/schemas.ts).
 *
 * Paths are the same document paths the app uses on the device (src/data/paths.ts):
 *   users/{uid} · trips/{tripId} · trips/{tripId}/{collection}/{id} · invites/{code}
 */

export const API_VERSION = 'v1';

/** A synced document: whatever the app stores, plus the server's version stamp. */
export interface WireDoc {
  id: string;
  updatedAt: number;
  /** Server version of this document. Sent back as `baseRev` with the next edit. */
  rev?: number;
  [key: string]: unknown;
}

/* ───────────────────────────── Auth ───────────────────────────── */

export interface WireUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}

export interface TokenPair {
  accessToken: string;
  /** Seconds until the access token expires. */
  expiresIn: number;
  refreshToken: string;
}

export interface AuthResponse extends TokenPair {
  user: WireUser;
}

export interface SignUpRequest {
  email: string;
  password: string;
  displayName: string;
}

export interface SignInRequest {
  email: string;
  password: string;
}

export interface OidcSignInRequest {
  provider: 'google' | 'apple';
  idToken: string;
  /** Apple only sends the name on the very first sign-in, so the app passes it along. */
  displayName?: string;
}

export interface RefreshRequest {
  refreshToken: string;
}

/* ───────────────────────────── Sync ───────────────────────────── */

export interface PushOp {
  /** Idempotency key: retrying the same op never applies it twice. */
  opId: string;
  path: string;
  op: 'set' | 'delete';
  /** The full document for `set`; omitted for `delete`. */
  data?: WireDoc | null;
  /** The server version this edit was made on top of. 0 = "I believe this is new"; null = unknown. */
  baseRev: number | null;
}

export interface PushRequest {
  ops: PushOp[];
}

/**
 * applied  — stored as sent.
 * merged   — combined with someone else's concurrent change; `doc` is the result to keep.
 * rejected — not stored. `doc` (when present) is the server's current copy to fall back to.
 */
export type PushStatus = 'applied' | 'merged' | 'rejected';

export type RejectReason =
  | 'forbidden' // not allowed to change this
  | 'not_a_member' // not on this trip (any more)
  | 'conflict' // someone changed it first and it can't be merged (e.g. an expense)
  | 'invalid' // failed validation
  | 'gone' // it was deleted
  | 'unsupported'; // unknown path

export interface PushResult {
  opId: string;
  path: string;
  status: PushStatus;
  /** Server version after this op (applied / merged). */
  rev?: number;
  doc?: WireDoc | null;
  reason?: RejectReason;
  /** Human-readable detail for `rejected`, safe to show. */
  message?: string;
}

export interface PushResponse {
  results: PushResult[];
}

export interface Change {
  path: string;
  /** The current document, or null when it was deleted. */
  doc: WireDoc | null;
}

export interface PullResponse {
  changes: Change[];
  /** Send this as `cursor` next time. */
  cursor: number;
  /** True when more changes are waiting — pull again straight away. */
  more: boolean;
  /** Trips I just joined: fetch a snapshot of each. */
  resync: string[];
  /** Trips I am no longer on: forget them locally. */
  dropped: string[];
  /** The cursor is too old (or 0): take a full snapshot instead. */
  reset: boolean;
}

export interface SnapshotResponse {
  docs: Change[];
  /** Feed position when the snapshot started; pull from here afterwards. */
  cursor: number;
  /** Opaque token for the next page, or null when done. */
  next: string | null;
}

export interface JoinTripRequest {
  code: string;
  /** How I appear to the crew. */
  member: { displayName: string; avatar: unknown };
}

export interface JoinTripResponse {
  tripId: string;
}

/** Realtime socket message (server → app): "something changed, pull". */
export interface Poke {
  type: 'poke';
  tripId: string | null;
  seq: number;
}

/* ───────────────────────────── Errors ───────────────────────────── */

/** RFC 9457 problem details, returned for every non-2xx response. */
export interface Problem {
  type: string;
  title: string;
  status: number;
  /** Stable machine-readable code, e.g. `invalid_credentials`. */
  code: string;
  detail?: string;
  requestId?: string;
  /** Field-level validation messages. */
  errors?: { path: string; message: string }[];
}
