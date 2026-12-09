/**
 * Bayar & Lapor SPT — paying the underpayment of an SPT Kurang Bayar before it is filed.
 * Built from the PRD "Pay & File SPT Kurang Bayar via Coretax Deposit / ID Billing" (8 Dec 2026).
 *
 * The rules live here as pure functions so they can be read against the PRD (US / AC ids in the
 * comments); components and `useSptPayment` never re-derive them. DJP endpoints mocked by the
 * composable: List Deposit (IFTXR089), Inquiry Billing (IF_PAY_032), Eksekusi Pembayaran
 * (IF_PAY_033). List Kompensasi (IFTXR092) is out of this PRD.
 *
 * One invariant holds across every path: the underpayment is covered before the SPT is filed,
 * either by the Coretax deposit at filing (option A) or by a paid ID Billing (option B).
 */

/** The prototype version that introduces the flow. */
export const SINCE_VERSION = 'bayar-lapor-spt'

/** SPT types in the PRD's scope. Only Tahunan Badan has a page in this prototype so far. */
export type SptPayType = 'PPN' | 'PPH_UNIFIKASI' | 'PPH_2126' | 'TAHUNAN_BADAN'

export const SPT_PAY_TYPE: Record<SptPayType, { label: string, taxType: string }> = {
  PPN: { label: 'SPT Masa PPN', taxType: 'PPN Dalam Negeri' },
  PPH_UNIFIKASI: { label: 'SPT Masa PPh Unifikasi', taxType: 'PPh Unifikasi' },
  PPH_2126: { label: 'SPT Masa PPh 21/26', taxType: 'PPh Pasal 21' },
  TAHUNAN_BADAN: { label: 'SPT Tahunan Badan', taxType: 'PPh Pasal 29 Badan' },
}

// ── Deposit (IFTXR089) ───────────────────────────────────────────────────────

/** List Deposit returns one entry per NTPN (PRD Decisions). */
export interface DepositNtpn {
  ntpn: string
  /** When the deposit was paid in (ISO date). */
  paidAt: string
  /** What is still usable on this NTPN. */
  balance: number
}

export const totalDeposit = (list: DepositNtpn[]) => list.reduce((sum, d) => sum + d.balance, 0)

export interface DepositCheck {
  total: number
  due: number
  /** Balance left after paying; 0 while the deposit is short. */
  after: number
  shortfall: number
  isEnough: boolean
}

/**
 * US-001 AC-04…06: total vs amount due vs what is left. The deposit must cover the full
 * amount — deposit and ID Billing are never combined on one SPT (BR), so a short deposit
 * is not "part payment", it sends the whole amount to ID Billing.
 */
export function depositCheck(list: DepositNtpn[], due: number): DepositCheck {
  const total = totalDeposit(list)
  const isEnough = total >= due
  return { total, due, after: isEnough ? total - due : 0, shortfall: isEnough ? 0 : due - total, isEnough }
}

/** US-002 AC-06 / AC-07: the selected deposit NTPNs must together cover the billing. */
export function ntpnCoverage(selected: DepositNtpn[], due: number) {
  const total = totalDeposit(selected)
  return { total, shortfall: Math.max(0, due - total), isCovered: selected.length > 0 && total >= due }
}

/**
 * How much of each selected NTPN the payment spends, in the order they are listed: every
 * one in full until the billing is covered, the last one only for what is still owed.
 * Assumption — the PRD does not say how an over-selection is spent.
 */
export function allocateNtpn(selected: DepositNtpn[], due: number): { ntpn: string, used: number }[] {
  let left = due
  return selected.map((d) => {
    const used = Math.min(d.balance, Math.max(0, left))
    left -= used
    return { ntpn: d.ntpn, used }
  }).filter(a => a.used > 0)
}

// ── ID Billing (IF_PAY_032 / IF_PAY_033) ─────────────────────────────────────

export type BillingStatus = 'unpaid' | 'paid' | 'expired'

/** How the underpayment was covered — the "method" of the tracking requirement. */
export type PayMethod = 'deposit' | 'billing_deposit' | 'mekari_pay' | 'outside'

export const PAY_METHOD_LABEL: Record<PayMethod, string> = {
  deposit: 'Deposit Pajak di Coretax',
  billing_deposit: 'ID Billing — deposit',
  mekari_pay: 'ID Billing — Mekari Pay',
  outside: 'ID Billing — di luar Mekari Pay',
}

export interface SptBilling {
  /** The 15-digit ID Billing. */
  id: string
  taxType: string
  masa: string
  /** Always the full amount due (US-002 BR). */
  amount: number
  /** ISO date-time. */
  expiresAt: string
  status: BillingStatus
  paidVia: PayMethod | null
  /** Present once paid — what the SPT is filed with. */
  ntpn: string | null
}

export interface BillingTarget {
  taxType: string
  masa: string
  amount: number
}

/**
 * US-002 AC-01: an unpaid billing is reused only when tax type, period and amount all match.
 * Amount is part of the match on purpose: if the SPT is edited and the underpayment changes,
 * the old billing no longer pays this return and a new one is needed.
 */
export function matchesBilling(billing: SptBilling, target: BillingTarget) {
  return billing.taxType === target.taxType && billing.masa === target.masa && billing.amount === target.amount
}

/** US-003 AC-01 / AC-02: Lapor is open only once a billing for this exact amount is paid. */
export function isPaidFor(billing: SptBilling | undefined, amount: number) {
  return !!billing && billing.status === 'paid' && !!billing.ntpn && billing.amount === amount
}

/** "123456789012345" → "1234 5678 9012 345" for reading; the copy button gives the raw digits. */
export const formatBillingId = (id: string) => id.replace(/(.{4})(?=.)/g, '$1 ')

export const formatDateTime = (iso: string) => {
  const d = new Date(iso)
  const pad = (x: number) => String(x).padStart(2, '0')
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export const formatDate = (iso: string) => formatDateTime(iso).slice(0, 10)

// ── NTPN typed in by the user (US-002 AC-09 / AC-10) ─────────────────────────

/** An NTPN is 16 letters and digits. */
export const NTPN_LENGTH = 16
export const normalizeNtpn = (raw: string) => raw.replace(/\s+/g, '').toUpperCase()
export const isNtpnFormat = (raw: string) => new RegExp(`^[A-Z0-9]{${NTPN_LENGTH}}$`).test(normalizeNtpn(raw))

export type NtpnReason = 'format' | 'invalid' | 'unmatched' | 'djp_unavailable'

/** AC-10: an NTPN that is not valid, or valid but for another billing, is never saved. */
export const NTPN_ERROR: Record<NtpnReason, string> = {
  format: `NTPN terdiri dari ${NTPN_LENGTH} karakter huruf dan angka.`,
  invalid: 'NTPN tidak ditemukan di DJP. Periksa kembali NTPN pada bukti penerimaan negara.',
  unmatched: 'NTPN ini bukan untuk ID Billing di atas. Masukkan NTPN dari pembayaran ID Billing ini.',
  djp_unavailable: 'Layanan DJP sedang tidak dapat dihubungi. NTPN belum disimpan, coba lagi beberapa saat.',
}

// ── Filing ───────────────────────────────────────────────────────────────────

export type FileErrorCode = 'DEPOSIT_INSUFFICIENT' | 'DJP_REJECTED'

/**
 * US-001 AC-09: DJP's answer at submit is final — the balance checked a moment ago may have
 * been spent by another user or another SPT. US-003 AC-04: any other rejection is shown as
 * DJP worded it. Either way the SPT stays as it was.
 */
export const FILE_ERROR: Record<FileErrorCode, { title: string, description: string }> = {
  DEPOSIT_INSUFFICIENT: {
    title: 'Deposit tidak mencukupi',
    description: 'Saldo deposit di Coretax berubah sejak diperiksa, sehingga DJP menolak pelaporan. SPT belum dilaporkan dan tidak ada deposit yang terpotong.',
  },
  DJP_REJECTED: {
    title: 'SPT ditolak DJP',
    description: 'Tidak dapat menyampaikan SPT Tahunan Badan saat SPT Masa PPN Desember belum disampaikan.',
  },
}

export const DEPOSIT_LOAD_ERROR = 'Saldo deposit belum bisa diambil dari Coretax. Ini bukan berarti deposit Anda kosong.'
export const NO_PERMISSION = 'Anda tidak memiliki izin untuk melaporkan SPT'
export const LAPOR_BLOCKED = 'Selesaikan pembayaran ID Billing untuk melapor SPT'

// ── Activity log + tracking (US-003 AC-05, tracking requirement) ─────────────

export type PayAction =
  | 'deposit_checked'
  | 'billing_reused'
  | 'billing_created'
  | 'billing_paid'
  | 'ntpn_rejected'
  | 'spt_filed'
  | 'spt_rejected'

export const PAY_ACTION_LABEL: Record<PayAction, string> = {
  deposit_checked: 'Cek deposit',
  billing_reused: 'Pakai ID Billing yang ada',
  billing_created: 'Buat ID Billing',
  billing_paid: 'ID Billing dibayar',
  ntpn_rejected: 'NTPN ditolak',
  spt_filed: 'SPT dilaporkan',
  spt_rejected: 'Lapor ditolak DJP',
}

export interface PayLogEntry {
  at: string
  user: string
  action: PayAction
  sptType: SptPayType
  method: PayMethod | null
  billingId: string | null
  ntpn: string | null
  amount: number
  /** DJP's error code on a rejection — the baseline the PRD says is not tracked today. */
  errorCode: string | null
}

// ── Dev scenarios ────────────────────────────────────────────────────────────

export type DepositScenario = 'enough' | 'short' | 'empty' | 'error'
export type BillingScenario = 'none' | 'existing' | 'expired'
export type LaporScenario = 'accept' | 'insufficient' | 'reject'
export type NtpnScenario = 'valid' | 'invalid' | 'unmatched'

export interface PayScenario {
  deposit: DepositScenario
  billing: BillingScenario
  lapor: LaporScenario
  ntpn: NtpnScenario
  /** The existing submit-SPT permission — the only gate on spending the deposit (PRD Decisions). */
  canSubmit: boolean
  /**
   * Prototype only: treat the seeded SPT as complete so the flow can be reached without
   * filling every lampiran first. Off = the real gate (pay and file only a complete SPT).
   */
  assumeComplete: boolean
}

export const DEFAULT_SCENARIO: PayScenario = {
  deposit: 'enough',
  billing: 'none',
  lapor: 'accept',
  ntpn: 'valid',
  canSubmit: true,
  assumeComplete: true,
}

const round = (value: number) => Math.round(value / 1000) * 1000

/**
 * Mock List Deposit, sized against the amount due so each scenario means the same thing on
 * any SPT. "Enough" is three NTPNs of which no single one covers the bill — so the picker
 * for an ID Billing has to combine them, which is the case the PRD decided to support.
 */
export function mockDeposits(scenario: DepositScenario, due: number): DepositNtpn[] {
  if (scenario === 'empty' || scenario === 'error') return []
  const parts = scenario === 'enough' ? [0.6, 0.45, 0.2] : [0.35, 0.2]
  const seeds = [
    { ntpn: '7F2A91C0D4E85B36', paidAt: '2026-10-14' },
    { ntpn: '3B6E08A7F1C92D54', paidAt: '2026-11-03' },
    { ntpn: '9D4C17E2B80A6F35', paidAt: '2026-11-27' },
  ]
  return parts.map((share, i) => ({ ...seeds[i]!, balance: Math.max(1000, round(due * share)) }))
}

/** Deterministic-looking mock identifiers; nothing here reaches DJP. */
export function mockBillingId() {
  return Array.from({ length: 15 }, () => Math.floor(Math.random() * 10)).join('')
}
export function mockNtpn() {
  const chars = '0123456789ABCDEF'
  return Array.from({ length: NTPN_LENGTH }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}
export function mockNtte() {
  return Array.from({ length: 16 }, () => Math.floor(Math.random() * 10)).join('')
}

/** A new ID Billing is payable for 7 days (mock; the real expiry comes from DJP). */
export const BILLING_VALID_DAYS = 7
