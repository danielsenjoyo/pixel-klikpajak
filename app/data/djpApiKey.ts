/**
 * API Key PJAP Coretax — the key a Wajib Pajak creates in Coretax so Klikpajak may call
 * the new DJP APIs on its behalf.
 *
 * PRD: Confluence PD/51418988545 "PRD – Connect Coretax API Key PJAP to Klikpajak"
 * (DRAFT, epic ATVAL-7765). Requirement ids in the comments below (P0-1 … P1-3) are that
 * page's Requirements tables, so a rule can be read back against the PRD.
 *
 * The rules live here as pure functions — status, format, masking, routing, group
 * summaries — and the components never re-derive them.
 */

import { companies } from '~/data/session'

/** The version that introduces the whole surface (CLAUDE.md: new surface ships gated). */
export const SINCE_VERSION = 'api-key-djp'

// ── Status ───────────────────────────────────────────────────────────────────

/**
 * Three states only. "Invalid" is DJP rejecting a key we hold — a timeout or a 5xx never
 * reaches it (P0-5), because a DJP outage would otherwise flip every connected company
 * to Invalid and send admins back to Coretax for a key that was never the problem.
 */
export type ConnectionStatus = 'connected' | 'not_connected' | 'invalid'

export interface KeyConnection {
  status: ConnectionStatus
  /**
   * Last 4 characters only (P0-1). The key itself is never held in the client — in the
   * real product it is encrypted at rest and never returned by the API, so the prototype
   * keeps nothing else either rather than modelling a readable copy that cannot exist.
   */
  maskedKey: string | null
  /** DD/MM/YYYY, as the rest of the prototype stores dates. */
  connectedAt: string | null
  lastCheckedAt: string | null
  /** Why DJP last refused it — drives the copy on the settings page. */
  lastError: ValidationReason | null
}

export const STATUS_LABEL: Record<ConnectionStatus, string> = {
  connected: 'Terhubung',
  not_connected: 'Belum terhubung',
  invalid: 'Tidak valid',
}

/** MpBadge `for="tableStatus"` types: completed=green, announcement=gray, critical=red. */
export const STATUS_BADGE: Record<ConnectionStatus, 'completed' | 'announcement' | 'critical'> = {
  connected: 'completed',
  not_connected: 'announcement',
  invalid: 'critical',
}

/** Both states block a key-dependent feature, and both are fixed the same way. */
export const needsKey = (status: ConnectionStatus) => status !== 'connected'

// ── Coretax, as the WP sees it ───────────────────────────────────────────────

/**
 * We are not listed under our own brand. This is the single highest-risk step of the
 * flow (PRD Risks: "Wrong PJAP chosen"), so the name is a constant used by the guide,
 * the paste hint and the rejection message alike — one place to change if DJP relists us.
 */
export const PJAP_NAME = 'PJAP Jurnal Consulting Indonesia'

/**
 * Coretax has no deep link to the API Key PJAP tab (PRD Context, step 3): the URL only
 * opens the page on its first tab, which is why step 3 of the checklist has to name the
 * tab in words. Listed as an ask to DJP.
 */
export const CORETAX_URL = 'https://coretaxdjp.pajak.go.id/'

export interface CoretaxStep {
  text: string
  /** Rendered emphasised — the part users get wrong when they skim. */
  highlight?: string
}

export const CORETAX_STEPS: CoretaxStep[] = [
  { text: 'Masuk ke Coretax dengan akun perusahaan ini.' },
  { text: 'Buka Portal Saya › Profil Saya › Nomor Identifikasi Eksternal.' },
  { text: 'Pilih tab API Key PJAP.', highlight: 'API Key PJAP' },
  { text: `Klik + API Key PJAP Baru, lalu pilih ${PJAP_NAME}.`, highlight: PJAP_NAME },
  { text: 'Salin nilai pada kolom Nomor Identifikasi.', highlight: 'Nomor Identifikasi' },
]

// ── Key format ───────────────────────────────────────────────────────────────

/**
 * DJP's Nomor Identifikasi is GUID-shaped. The format is still an open question in the
 * PRD (D1), so the check is deliberately shallow: it catches a pasted NPWP or a copied
 * label, and leaves the verdict to DJP (P0-2 — format check on paste, then the DJP call).
 */
export const KEY_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Users paste from a table cell, so stray whitespace is the norm, not an error. */
export const normaliseKey = (raw: string) => raw.trim()

export const isKeyFormat = (raw: string) => KEY_PATTERN.test(normaliseKey(raw))

/** What the settings page shows after saving (P0-1): the last 4 characters, nothing more. */
export function maskKey(raw: string): string {
  const key = normaliseKey(raw)
  return `•••• •••• ${key.slice(-4)}`
}

// ── Validation ───────────────────────────────────────────────────────────────

export type ValidationReason = 'format' | 'rejected' | 'other_npwp' | 'djp_unavailable'

export interface ValidationResult {
  ok: boolean
  reason: ValidationReason | null
}

/**
 * The messages from the PRD's Error states table, in Bahasa Indonesia. Each one names the
 * most likely cause and the fix, because the user is two products away from the mistake
 * by the time they read it.
 *
 * Whether DJP's responses can actually be told apart is open (discovery D2–D5). Until
 * they can, `rejected` is the fallback, and nothing here invents a cause we cannot prove.
 */
export const ERROR_COPY: Record<ValidationReason, { title: string, description: string }> = {
  format: {
    title: 'Ini sepertinya bukan API Key PJAP',
    description: 'Salin nilai pada kolom "Nomor Identifikasi" di tab API Key PJAP, bukan nama atau tanggal.',
  },
  rejected: {
    title: 'DJP tidak menerima kunci ini',
    description: `Pastikan Anda memilih ${PJAP_NAME} dan masuk ke Coretax sebagai perusahaan ini.`,
  },
  other_npwp: {
    title: 'Kunci ini milik perusahaan lain',
    description: 'Ganti ke perusahaan yang benar di Coretax, lalu buat API Key PJAP baru untuk perusahaan ini.',
  },
  djp_unavailable: {
    title: 'Kunci belum bisa diperiksa ke DJP',
    description: 'Layanan DJP sedang tidak bisa dihubungi. Coba lagi dalam beberapa menit.',
  },
}

/** What a key stopping work looks like on the feature that needed it (P0-5). */
export const revokedNotice = (feature: string) =>
  `API Key PJAP DJP Anda tidak berlaku lagi (kemungkinan dibatalkan di Coretax). Hubungkan ulang untuk memakai ${feature}.`

/**
 * How DJP answers. A dev scenario rather than a guess from the pasted value: the real
 * verdict comes from DJP, so the prototype makes it an input instead of pretending the
 * client can tell a revoked key from a mistyped one.
 */
export type DjpResponse = 'accept' | 'reject' | 'other_npwp' | 'unavailable'

export const DJP_RESPONSES: { value: DjpResponse, label: string }[] = [
  { value: 'accept', label: 'Diterima DJP' },
  { value: 'reject', label: 'Ditolak DJP' },
  { value: 'other_npwp', label: 'Milik NPWP lain' },
  { value: 'unavailable', label: 'DJP tidak merespons' },
]

/**
 * Format first, then DJP (P0-2). The order matters: a value that is not key-shaped must
 * never reach DJP, so the user gets the one message they can act on without waiting.
 */
export function validateKey(raw: string, djp: DjpResponse): ValidationResult {
  if (!isKeyFormat(raw)) return { ok: false, reason: 'format' }
  if (djp === 'accept') return { ok: true, reason: null }
  if (djp === 'other_npwp') return { ok: false, reason: 'other_npwp' }
  if (djp === 'unavailable') return { ok: false, reason: 'djp_unavailable' }
  return { ok: false, reason: 'rejected' }
}

/**
 * A failed check only moves the stored status when DJP actually judged a key we hold.
 *
 * Two cases that look alike and are not: a key that was Connected and is now refused is
 * Invalid — something changed in Coretax and a filing is about to fail. A wrong value
 * pasted during setup is not: the company still has no key, so it stays Not connected and
 * the panel's own message handles it. Marking the second one Invalid would raise a red
 * banner about a key that never existed.
 *
 * An unreachable DJP judged nothing at all (P0-5), so it leaves the status alone — an
 * outage must not mark every working key Invalid and send every admin back to Coretax.
 */
export function statusAfter(current: ConnectionStatus, result: ValidationResult): ConnectionStatus {
  if (result.ok) return 'connected'
  if (result.reason === 'djp_unavailable' || result.reason === 'format') return current
  return current === 'connected' ? 'invalid' : current
}

// ── Who may connect ──────────────────────────────────────────────────────────

/**
 * Open question in the PRD ("Which Klikpajak roles may manage the key: Owner only, or
 * Owner and Admin?"). The prototype assumes Owner and Admin, and keeps the decision in
 * one function so the narrower answer is a one-line change.
 */
export type KeyRole = 'owner' | 'admin' | 'staff'

export const ROLE_LABEL: Record<KeyRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  staff: 'Staf pajak',
}

export const canManageKey = (role: KeyRole) => role === 'owner' || role === 'admin'

// ── Entities (group view, P1-1) ──────────────────────────────────────────────

export interface EntityRow {
  companyId: number
  name: string
  npwp: string
  status: ConnectionStatus
  lastCheckedAt: string | null
}

export interface GroupSummary {
  total: number
  connected: number
  notConnected: number
  invalid: number
}

export function summarise(rows: EntityRow[]): GroupSummary {
  return {
    total: rows.length,
    connected: rows.filter(r => r.status === 'connected').length,
    notConnected: rows.filter(r => r.status === 'not_connected').length,
    invalid: rows.filter(r => r.status === 'invalid').length,
  }
}

/**
 * The next entity the guided sequence should open (P1-2), and its position in the
 * queue — "Hubungkan entitas berikutnya (3 dari 30)" counts entities still to do, not
 * rows in the table, so finishing one makes the count fall.
 */
export function nextToConnect(rows: EntityRow[], afterId?: number): { row: EntityRow, done: number, total: number } | null {
  const pending = rows.filter(r => needsKey(r.status))
  if (!pending.length) return null
  const total = rows.length
  const after = pending.findIndex(r => r.companyId === afterId)
  const row = pending[after + 1] ?? pending[0]!
  return { row, done: total - pending.length + 1, total }
}

// ── Seed ─────────────────────────────────────────────────────────────────────

/**
 * Where the six seeded companies start. The active company (188311) starts unconnected
 * on purpose: the just-in-time prompt is the main entry point in v1, and a prototype that
 * opens already connected can never show it.
 */
export const SEED_CONNECTIONS: Record<number, KeyConnection> = {
  188311: { status: 'not_connected', maskedKey: null, connectedAt: null, lastCheckedAt: null, lastError: null },
  188312: { status: 'connected', maskedKey: '•••• •••• 9f21', connectedAt: '12/09/2026', lastCheckedAt: '16/11/2026', lastError: null },
  // No mask on an invalid one: DJP refused the key, so Klikpajak no longer holds a
  // working one — showing four characters of it would read as if it were still in place.
  188313: { status: 'invalid', maskedKey: null, connectedAt: '03/08/2026', lastCheckedAt: '15/11/2026', lastError: 'rejected' },
  188314: { status: 'connected', maskedKey: '•••• •••• 71ba', connectedAt: '28/10/2026', lastCheckedAt: '17/11/2026', lastError: null },
  188315: { status: 'not_connected', maskedKey: null, connectedAt: null, lastCheckedAt: null, lastError: null },
  188316: { status: 'not_connected', maskedKey: null, connectedAt: null, lastCheckedAt: null, lastError: null },
}

export const emptyConnection = (): KeyConnection => ({
  status: 'not_connected', maskedKey: null, connectedAt: null, lastCheckedAt: null, lastError: null,
})

export function entityRows(connections: Record<number, KeyConnection>): EntityRow[] {
  return companies.map(c => ({
    companyId: c.id,
    name: c.name,
    npwp: c.npwp,
    status: (connections[c.id] ?? emptyConnection()).status,
    lastCheckedAt: (connections[c.id] ?? emptyConnection()).lastCheckedAt,
  }))
}

// ── Tracking (P0-6) ──────────────────────────────────────────────────────────

/** The Mixpanel events named in the PRD's Success metrics, verbatim. */
export const EVENTS = {
  promptViewed: 'djp_api_key_prompt_viewed',
  openCoretaxClicked: 'djp_api_key_open_coretax_clicked',
  pasted: 'djp_api_key_pasted',
  validationSucceeded: 'djp_api_key_validation_succeeded',
  validationFailed: 'djp_api_key_validation_failed',
  invalidDetected: 'djp_api_key_invalid_detected',
  removed: 'djp_api_key_removed',
} as const

export type EventName = typeof EVENTS[keyof typeof EVENTS]

/** Where the flow was entered from — a property on every event (P0-6). */
export type EntryPoint = 'just_in_time' | 'settings' | 'group_view'

export interface TrackedEvent {
  name: EventName
  at: number
  props: Record<string, string | number | null>
}

/** Features that need the key, named in the copy the user reads when one is blocked. */
export const KEY_FEATURES = {
  billing: 'kode billing SPT',
  /** Bayar & Lapor SPT: List Deposit, Inquiry Billing and Eksekusi Pembayaran all go through the key. */
  payment: 'Bayar & Lapor SPT',
  signer: 'daftar penandatangan DJP',
} as const
