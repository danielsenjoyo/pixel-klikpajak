/**
 * Klikpajak Repackaging — package, quota and entitlement model.
 * PRD: Confluence PD/51248267285 "[PRD] Klikpajak Repackaging" (26Q3).
 * Source copy: jurnal-tax pages/setting/Account/UploadQuota.
 *
 * Four paid/freemium tiers collapse into Freemium / Quota / Quota - Cumulative plus
 * per-module top-ups. Everything the UI branches on is derived here as a pure function
 * of the seed, so the rules can be read against the PRD without opening a component.
 */
import { daysUntil, dmyFromToday, formatDmy, parseDmyDate } from '~/utils/date'

export type PackageId =
  | 'freemium'
  | 'quota'
  | 'quota-cumulative'
  /** Pre-repackaging freemium tiers; migrate to Freemium at login after cutover (BR-015). */
  | 'legacy-basic'
  | 'legacy-small'

export type ModuleId = 'efaktur' | 'ebupot-unifikasi' | 'ebupot-2126'

/** Quota is never pooled across modules — BR-006, and the §4 non-goal rejecting unification. */
export const MODULES: { id: ModuleId, label: string }[] = [
  { id: 'efaktur', label: 'e-Faktur' },
  { id: 'ebupot-unifikasi', label: 'e-Bupot Unifikasi' },
  { id: 'ebupot-2126', label: 'e-Bupot 21/26' },
]

/** BR-012: warn at 20% remaining, across Freemium, Quota and Cumulative alike. */
export const LOW_QUOTA_RATIO = 0.2
/** BR-022 / VR-02, resolved in OQ-01: "nearing renewal" is 21 days before the end date. */
export const RENEWAL_WARNING_DAYS = 21
/** BR-003: Standard quota resets on the 3rd of each calendar month. */
export const QUOTA_RESET_DAY = 3
/**
 * Last day a Standard top-up stays valid. PRD §5 writes this as "ends at 2 every month";
 * confirmed with the PM to mean the 2nd — the day before the monthly reset — so a top-up
 * bought mid-month never survives into the next cycle. This is exactly the waste that
 * Cumulative's end-date-tied top-up (BR-023) is sold against.
 */
export const TOPUP_LAST_DAY = QUOTA_RESET_DAY - 1
/** BR-002: Freemium grants 20 per module, lifetime. */
export const FREEMIUM_QUOTA = 20
/** BR-015: fixed cutover for the login-triggered migration off Basic/Small. */
export const MIGRATION_CUTOVER = '03/01/2027'
/** BR-004: Cumulative requires a minimum 6-month commitment. */
export const CUMULATIVE_MIN_MONTHS = 6

/**
 * The self-service purchase surface is Marketing-owned (PRD §12 item 8), so every CTA
 * leaves the app here. One constant, so there is a single place to repoint it.
 */
export const PURCHASE_URL = 'https://www.klikpajak.id/harga'

/**
 * Where BR-022 sends a Standard customer whose quota ran out near renewal. Routing this
 * to the Account Manager rather than the subscription-management team is still open in
 * the PRD (Story 3 dependencies), so this is a placeholder for the real channel.
 */
export const SUPPORT_URL = 'https://bantuan.klikpajak.id'

/**
 * Self-serve renewal and top-up — Self-serve Subscription PRD, a separate scope from
 * Repackaging. In that prototype version both are bought on the in-app checkout
 * (/v2/main/setting/quota-management/checkout) instead of PURCHASE_URL. This is the
 * prototype version that also replaces BR-022's Account Manager hand-off with renewal.
 */
export const SELF_SERVE_RENEWAL_SINCE = 'self-serve-subscription'

export interface ModuleQuota {
  /** Monthly allotment for Standard; the whole pooled term allotment for Cumulative (VR-01). */
  total: number
  used: number
}

export interface PurchaseRow {
  id: string
  packageName: string
  startDate: string | null
  endDate: string | null
  quota: Partial<Record<ModuleId, number>>
  isActive: boolean
  /** Null for Freemium, which is never purchased. */
  amount: number | null
}

export interface Subscription {
  packageId: PackageId
  packageName: string
  startDate: string | null
  /** Null means lifetime — Freemium never expires (BR-002). */
  endDate: string | null
  /** Cumulative only: the committed term, so the pool reads as monthly x term (AC-001). */
  termMonths: number | null
  quota: Record<ModuleId, ModuleQuota>
  history: PurchaseRow[]
}

export type QuotaState = 'healthy' | 'low' | 'exhausted'

/** Where a blocked document creation sends the user. */
/**
 * `renew` exists only under the Self-serve subscription version: the same customer
 * the Repackaging PRD sends to `contact-am`, offered self-serve renewal first and top-up
 * second instead.
 */
export type ExhaustionRoute = 'upgrade' | 'topup' | 'contact-am' | 'renew' | 'topup-cumulative'

// ── Rules ────────────────────────────────────────────────────────────────────

export function remaining(q: ModuleQuota): number {
  return Math.max(0, q.total - q.used)
}

export function isExhausted(q: ModuleQuota): boolean {
  return remaining(q) <= 0
}

/**
 * BR-012 / VR-01: the threshold is a share of the CID's own total for that package type,
 * never a fixed number — 4 of 20 on Freemium and 1,200 of 6,000 on a Cumulative pool are
 * both "20% left".
 */
export function isLowQuota(q: ModuleQuota): boolean {
  return q.total > 0 && remaining(q) <= q.total * LOW_QUOTA_RATIO
}

export function quotaState(q: ModuleQuota): QuotaState {
  if (isExhausted(q)) return 'exhausted'
  return isLowQuota(q) ? 'low' : 'healthy'
}

/**
 * Share of the allotment still available, which is what the quota bar renders.
 *
 * Deliberately remaining and not used: every number on a module card counts what is
 * left, so a bar that filled with consumption would move opposite to the figure above
 * it, and a short bar would read as "nearly empty" when it meant "barely touched".
 */
export function remainingPercent(q: ModuleQuota): number {
  if (q.total <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((remaining(q) / q.total) * 100)))
}

export function isFreemium(sub: Subscription): boolean {
  return sub.packageId === 'freemium'
}

export function isCumulative(sub: Subscription): boolean {
  return sub.packageId === 'quota-cumulative'
}

export function isLegacy(sub: Subscription): boolean {
  return sub.packageId === 'legacy-basic' || sub.packageId === 'legacy-small'
}

/** BR-003 vs BR-004: only Standard resets monthly. */
export function resetsMonthly(sub: Subscription): boolean {
  return sub.packageId === 'quota' || isLegacy(sub)
}

export function daysToRenewal(sub: Subscription, today?: Date): number | null {
  return sub.endDate ? daysUntil(sub.endDate, today) : null
}

/** True once the end date has passed. Freemium has none, so it never expires (BR-002). */
export function isExpired(sub: Subscription, today?: Date): boolean {
  const days = daysToRenewal(sub, today)
  return days !== null && days < 0
}

/**
 * BR-022 / VR-02. Freemium has no end date, so it is never "nearing renewal".
 *
 * A lapsed subscription stays inside this window rather than dropping out of the far
 * side of it. The floor used to be `days >= 0`, which meant that the day after a Standard
 * subscription expired, exhaustionRoute() silently flipped from 'contact-am' back to
 * 'topup' — offering a self-serve top-up to someone whose subscription had already ended,
 * which is the single outcome BR-022 exists to prevent.
 */
export function isNearingRenewal(sub: Subscription, today?: Date): boolean {
  const days = daysToRenewal(sub, today)
  return days !== null && days <= RENEWAL_WARNING_DAYS
}

export function worstState(sub: Subscription): QuotaState {
  const states = MODULES.map(m => quotaState(sub.quota[m.id]))
  if (states.includes('exhausted')) return 'exhausted'
  return states.includes('low') ? 'low' : 'healthy'
}

/**
 * BR-021 / BR-022 / BR-023 — the one branch the PRD cares most about getting right.
 * Standard near its renewal date is handed to an Account Manager rather than a top-up,
 * because top-up quota bought then would expire at the next reset anyway. Cumulative
 * keeps self-serve top-up at any point in the term; that quota just inherits the main
 * subscription's end date.
 *
 * `selfServeRenewal` (Self-serve subscription version) swaps the Account Manager
 * hand-off for self-serve renewal; every other branch is identical.
 */
export function exhaustionRoute(
  sub: Subscription,
  today?: Date,
  opts: { selfServeRenewal?: boolean } = {},
): ExhaustionRoute {
  if (isFreemium(sub) || isLegacy(sub)) return 'upgrade'
  if (isCumulative(sub)) return 'topup-cumulative'
  if (!isNearingRenewal(sub, today)) return 'topup'
  return opts.selfServeRenewal ? 'renew' : 'contact-am'
}

/** BR-015: migration is lazy and login-triggered, so it only fires on or after cutover. */
export function isMigrationDue(sub: Subscription, today: Date = new Date()): boolean {
  if (!isLegacy(sub)) return false
  const cutover = parseDmyDate(MIGRATION_CUTOVER)
  if (!cutover) return false
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return start.getTime() >= cutover.getTime()
}

/**
 * The Freemium package a migrated Basic/Small CID lands on. AC-004: whatever quota is
 * discarded here is what the CID's normal monthly reset would have taken anyway, because
 * cutover falls on the same day of the month as the reset.
 */
export function migratedToFreemium(sub: Subscription): Subscription {
  return {
    ...sub,
    packageId: 'freemium',
    packageName: 'Klikpajak Freemium',
    startDate: MIGRATION_CUTOVER,
    endDate: null,
    termMonths: null,
    quota: {
      'efaktur': { total: FREEMIUM_QUOTA, used: 0 },
      'ebupot-unifikasi': { total: FREEMIUM_QUOTA, used: 0 },
      'ebupot-2126': { total: FREEMIUM_QUOTA, used: 0 },
    },
  }
}

// ── Seed ─────────────────────────────────────────────────────────────────────

/**
 * One scenario per seeded company, so switching company in the account menu walks the
 * whole state matrix without any dev-only control. Dates are relative to late 2026 to
 * keep the 21-day renewal window reachable.
 */
/**
 * The two renewal-window scenarios carry dates relative to today rather than pinned ones,
 * so the 21-day window (BR-022) and the end-date-tied Cumulative top-up (BR-023) stay
 * reachable whenever the prototype is opened. Pinned dates had already drifted past: both
 * of these had expired or were days from it. Term length is a declared field
 * (`termMonths`), not derived from the dates, so nothing contradicts the start dates.
 */
const STANDARD_RENEWAL_END = dmyFromToday(18)
const CUMULATIVE_RENEWAL_END = dmyFromToday(5)

export const SUBSCRIPTIONS: Record<number, Subscription> = {
  // Standard, eFaktur at exactly the 20% line and 18 days from renewal: the AC-013 case
  // where the quota warning and the renewal reminder must both show.
  188311: {
    packageId: 'quota',
    packageName: 'Klikpajak Quota',
    startDate: '01/01/2026',
    endDate: STANDARD_RENEWAL_END,
    termMonths: null,
    quota: {
      'efaktur': { total: 1000, used: 800 },
      'ebupot-unifikasi': { total: 500, used: 150 },
      'ebupot-2126': { total: 300, used: 60 },
    },
    // Deliberately unsorted, the way an API would hand it over. QuotaHistoryTable
    // imposes active-first, then newest-first.
    history: [
      { id: 'inv-2025-01', packageName: 'Pro 300', startDate: '01/01/2025', endDate: '31/12/2025', quota: { 'efaktur': 300, 'ebupot-unifikasi': 300 }, isActive: false, amount: 1_800_000 },
      { id: 'inv-2026-03', packageName: 'Top Up Kuota e-Faktur', startDate: '05/03/2026', endDate: '02/04/2026', quota: { efaktur: 300 }, isActive: false, amount: 500_100 },
      { id: 'inv-2026-01', packageName: 'Klikpajak Quota', startDate: '01/01/2026', endDate: STANDARD_RENEWAL_END, quota: { 'efaktur': 1000, 'ebupot-unifikasi': 500, 'ebupot-2126': 300 }, isActive: true, amount: 2_160_000 },
    ],
  },

  // Freemium, everything healthy: the persistent lifetime banner (BR-020 / AC-007) and
  // an empty purchase history.
  188312: {
    packageId: 'freemium',
    packageName: 'Klikpajak Freemium',
    startDate: '14/02/2026',
    endDate: null,
    termMonths: null,
    quota: {
      'efaktur': { total: FREEMIUM_QUOTA, used: 3 },
      'ebupot-unifikasi': { total: FREEMIUM_QUOTA, used: 1 },
      'ebupot-2126': { total: FREEMIUM_QUOTA, used: 0 },
    },
    history: [],
  },

  // Freemium with eFaktur at zero while the other two stay healthy: per-module
  // independence (AC-010) and the zero-quota upgrade modal (AC-009).
  188313: {
    packageId: 'freemium',
    packageName: 'Klikpajak Freemium',
    startDate: '02/06/2026',
    endDate: null,
    termMonths: null,
    quota: {
      'efaktur': { total: FREEMIUM_QUOTA, used: FREEMIUM_QUOTA },
      'ebupot-unifikasi': { total: FREEMIUM_QUOTA, used: 5 },
      'ebupot-2126': { total: FREEMIUM_QUOTA, used: 2 },
    },
    history: [],
  },

  // Cumulative: a 6-month pool, one module low against the pooled total (VR-01) and one
  // exhausted 12 days from the end date — BR-023's case, where top-up stays self-serve
  // even though a Standard CID at the same point would be sent to an Account Manager.
  188314: {
    packageId: 'quota-cumulative',
    packageName: 'Klikpajak Quota - Cumulative',
    startDate: '20/04/2026',
    endDate: CUMULATIVE_RENEWAL_END,
    termMonths: CUMULATIVE_MIN_MONTHS,
    quota: {
      'efaktur': { total: 6000, used: 4900 },
      'ebupot-unifikasi': { total: 1800, used: 400 },
      'ebupot-2126': { total: 1200, used: 1200 },
    },
    history: [
      { id: 'inv-cum-2026', packageName: 'Klikpajak Quota - Cumulative', startDate: '20/04/2026', endDate: CUMULATIVE_RENEWAL_END, quota: { 'efaktur': 6000, 'ebupot-unifikasi': 1800, 'ebupot-2126': 1200 }, isActive: true, amount: 12_312_000 },
    ],
  },

  // Standard with e-Faktur exhausted but the subscription still mid-term: the BR-021 case,
  // and the only seed where self-serve top-up is offered. Without it the plain top-up route
  // is unreachable, because 188311 always sits inside the 21-day Account Manager window.
  188316: {
    packageId: 'quota',
    packageName: 'Klikpajak Quota',
    startDate: '01/02/2026',
    endDate: '31/01/2027',
    termMonths: null,
    quota: {
      'efaktur': { total: 3000, used: 3000 },
      'ebupot-unifikasi': { total: 1000, used: 220 },
      'ebupot-2126': { total: 600, used: 90 },
    },
    history: [
      { id: 'inv-gln-2026', packageName: 'Klikpajak Quota', startDate: '01/02/2026', endDate: '31/01/2027', quota: { 'efaktur': 3000, 'ebupot-unifikasi': 1000, 'ebupot-2126': 600 }, isActive: true, amount: 5_060_000 },
    ],
  },

  // Still on a legacy freemium tier: migrates to Freemium on load once past cutover
  // (BR-015 / Story 2 AC-001), which surfaces the one-time confirmation notice (AC-002).
  188315: {
    packageId: 'legacy-basic',
    packageName: 'Basic',
    startDate: '10/09/2025',
    endDate: null,
    termMonths: null,
    quota: {
      'efaktur': { total: 50, used: 35 },
      'ebupot-unifikasi': { total: 50, used: 10 },
      'ebupot-2126': { total: 50, used: 0 },
    },
    history: [],
  },
}

export function moduleLabel(id: ModuleId): string {
  return MODULES.find(m => m.id === id)?.label ?? id
}

// ── Dev-only scenario helpers ────────────────────────────────────────────────
// Used by QuotaDevPanel to fabricate combinations the six seeded companies do not
// cover. They live here, next to the rules they exercise, so a reviewer can see that
// the panel only ever produces states the real model allows.

/** Rewrite `used` so the module lands in `next`, keeping its total. */
export function withState(q: ModuleQuota, next: QuotaState): ModuleQuota {
  if (next === 'exhausted') return { ...q, used: q.total }
  // Exactly on the threshold: remaining === 20% of total, which BR-012 counts as low.
  if (next === 'low') return { ...q, used: q.total - Math.floor(q.total * LOW_QUOTA_RATIO) }
  return { ...q, used: Math.floor(q.total * 0.5) }
}

interface PackagePreset {
  name: string
  totals: Record<ModuleId, number>
  termMonths: number | null
  hasEndDate: boolean
}

const PACKAGE_PRESETS: Record<PackageId, PackagePreset> = {
  'freemium': { name: 'Klikpajak Freemium', totals: { 'efaktur': FREEMIUM_QUOTA, 'ebupot-unifikasi': FREEMIUM_QUOTA, 'ebupot-2126': FREEMIUM_QUOTA }, termMonths: null, hasEndDate: false },
  'quota': { name: 'Klikpajak Quota', totals: { 'efaktur': 1000, 'ebupot-unifikasi': 500, 'ebupot-2126': 300 }, termMonths: null, hasEndDate: true },
  // Totals are the pooled term allotment (monthly x 6), which is what VR-01 measures against.
  'quota-cumulative': { name: 'Klikpajak Quota - Cumulative', totals: { 'efaktur': 6000, 'ebupot-unifikasi': 1800, 'ebupot-2126': 1200 }, termMonths: CUMULATIVE_MIN_MONTHS, hasEndDate: true },
  'legacy-basic': { name: 'Basic', totals: { 'efaktur': 50, 'ebupot-unifikasi': 50, 'ebupot-2126': 50 }, termMonths: null, hasEndDate: false },
  'legacy-small': { name: 'Small', totals: { 'efaktur': 100, 'ebupot-unifikasi': 100, 'ebupot-2126': 100 }, termMonths: null, hasEndDate: false },
}

/** Switch package, keeping each module at the quota state it is already in. */
export function applyPackagePreset(sub: Subscription, packageId: PackageId, days = 18): Subscription {
  const preset = PACKAGE_PRESETS[packageId]
  const quota = {} as Record<ModuleId, ModuleQuota>
  for (const m of MODULES) {
    quota[m.id] = withState({ total: preset.totals[m.id], used: 0 }, quotaState(sub.quota[m.id]))
  }
  return {
    ...sub,
    packageId,
    packageName: preset.name,
    termMonths: preset.termMonths,
    endDate: preset.hasEndDate ? (sub.endDate ?? dmyFromToday(days)) : null,
    quota,
  }
}

/**
 * The next time a Standard balance resets (BR-003, the 3rd of the month).
 *
 * Shown once, on the package card: "200 left this month" means very different things on
 * the 1st and the 28th, so the date is spelled out rather than left to the reset rule.
 */
export function nextResetDate(today: Date = new Date()): string {
  const base = today.getDate() < QUOTA_RESET_DAY
    ? new Date(today.getFullYear(), today.getMonth(), QUOTA_RESET_DAY)
    : new Date(today.getFullYear(), today.getMonth() + 1, QUOTA_RESET_DAY)
  return formatDmy(base)
}

/** Last day a Standard top-up bought today stays valid: the day before the next reset (TOPUP_LAST_DAY). */
export function topupValidUntil(today: Date = new Date()): string {
  const reset = parseDmyDate(nextResetDate(today))!
  return formatDmy(new Date(reset.getFullYear(), reset.getMonth(), reset.getDate() - 1))
}

// ── Self-serve checkout (Self-serve subscription version) ────────────────────
// Benchmarked on Jurnal FUP "Kuota tambahan" checkout: a cart of lines on the left, the
// payment breakdown on the right. A cart is either one renewal or one or more top-ups —
// never both, because a top-up bought alongside a renewal would expire at the next reset
// before the new term even starts.

/**
 * TODO(pricing): placeholder prices so the checkout can be reviewed. The real price list
 * belongs to Marketing/Billing (PRD §12 item 8); nothing here is a commitment.
 */
export const TOPUP_PACK: Record<ModuleId, { size: number, price: number }> = {
  'efaktur': { size: 100, price: 150_000 },
  'ebupot-unifikasi': { size: 100, price: 100_000 },
  'ebupot-2126': { size: 100, price: 100_000 },
}

/** A self-serve renewal extends the subscription by one year. */
export const RENEWAL_MONTHS = 12

/**
 * PPN on a digital service: 12% on DPP nilai lain 11/12 (PMK 131/2024), so 11% of the
 * price in effect. Rounded to whole rupiah.
 */
export const PPN_RATE = 0.12
export const PPN_DPP_RATIO = 11 / 12

export function ppnOf(subtotal: number): number {
  return Math.round(subtotal * PPN_DPP_RATIO * PPN_RATE)
}

export type CheckoutLine =
  | { kind: 'renew' }
  | { kind: 'topup', moduleId: ModuleId, packs: number }

/** Renewal needs an end date to extend; Freemium and the legacy tiers go to "Lihat paket". */
export function canRenew(sub: Subscription): boolean {
  return sub.endDate !== null && !isFreemium(sub) && !isLegacy(sub)
}

/** Top-up needs a live paid subscription; after lapse only renewal makes sense. */
export function canTopup(sub: Subscription, today?: Date): boolean {
  return canRenew(sub) && !isExpired(sub, today)
}

/** Renewal is priced like the term it replaces: the active purchase row. */
export function renewalPrice(sub: Subscription): number {
  return sub.history.find(r => r.isActive && r.packageName === sub.packageName)?.amount ?? 0
}

/** The new term: the day after the current end date (or today, if lapsed), for a year. */
export function renewalPeriod(sub: Subscription, today: Date = new Date()): { start: string, end: string } {
  const end = parseDmyDate(sub.endDate)
  const base = end && end.getTime() >= new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
    ? new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1)
    : new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const last = new Date(base.getFullYear(), base.getMonth() + RENEWAL_MONTHS, base.getDate() - 1)
  return { start: formatDmy(base), end: formatDmy(last) }
}

/**
 * How long a top-up bought today lasts. Cumulative: the main end date (BR-023). Standard:
 * the day before the next reset (TOPUP_LAST_DAY) — and never past the subscription's own
 * end date, which can fall earlier inside the renewal window.
 */
export function topupValidity(sub: Subscription, today: Date = new Date()): string {
  if (isCumulative(sub)) return sub.endDate ?? topupValidUntil(today)
  const untilReset = topupValidUntil(today)
  const end = parseDmyDate(sub.endDate)
  const reset = parseDmyDate(untilReset)
  return end && reset && end.getTime() < reset.getTime() ? sub.endDate! : untilReset
}

export function lineUnitPrice(sub: Subscription, line: CheckoutLine): number {
  return line.kind === 'renew' ? renewalPrice(sub) : TOPUP_PACK[line.moduleId].price
}

export function lineAmount(sub: Subscription, line: CheckoutLine): number {
  return line.kind === 'renew' ? renewalPrice(sub) : TOPUP_PACK[line.moduleId].price * line.packs
}

/** What a paid cart does to the subscription. Mocked payment; the rules are the real ones. */
export function applyCheckout(sub: Subscription, lines: CheckoutLine[], today: Date = new Date()): Subscription {
  const next: Subscription = structuredClone(sub)
  const stamp = formatDmy(today)
  for (const line of lines) {
    if (line.kind === 'renew') {
      const period = renewalPeriod(sub, today)
      next.endDate = period.end
      next.history.unshift({
        id: `renew-${stamp}`,
        packageName: sub.packageName,
        startDate: period.start,
        endDate: period.end,
        quota: Object.fromEntries(MODULES.map(m => [m.id, sub.quota[m.id].total])),
        isActive: true,
        amount: renewalPrice(sub),
      })
    }
    else {
      const added = TOPUP_PACK[line.moduleId].size * line.packs
      next.quota[line.moduleId] = { ...next.quota[line.moduleId], total: next.quota[line.moduleId].total + added }
      next.history.unshift({
        id: `topup-${line.moduleId}-${stamp}`,
        packageName: `Top Up Kuota ${moduleLabel(line.moduleId)}`,
        startDate: stamp,
        endDate: topupValidity(sub, today),
        quota: { [line.moduleId]: added },
        isActive: true,
        amount: lineAmount(sub, line),
      })
    }
  }
  return next
}
