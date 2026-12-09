import {
  BILLING_VALID_DAYS,
  DEFAULT_SCENARIO,
  FILE_ERROR,
  type BillingTarget,
  type DepositNtpn,
  type FileErrorCode,
  type NtpnReason,
  type PayAction,
  type PayLogEntry,
  type PayMethod,
  type PayScenario,
  type SptBilling,
  type SptPayType,
  isNtpnFormat,
  matchesBilling,
  mockBillingId,
  mockDeposits,
  mockNtpn,
  mockNtte,
  normalizeNtpn,
  ntpnCoverage,
} from '~/data/sptPayment'

interface PayState {
  /** The one active ID Billing per SPT (US-002 BR). */
  billings: Record<string, SptBilling>
  log: PayLogEntry[]
  scenario: PayScenario
}

/** What a call needs to know about the SPT being paid. */
export interface PayTarget extends BillingTarget {
  sptId: string
  sptType: SptPayType
}

export type FileResult = { ok: true, ntte: string } | { ok: false, code: FileErrorCode, title: string, description: string }

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const CALL_MS = 900

/**
 * Mock backend for Bayar & Lapor SPT. Rules come from `data/sptPayment.ts`; this only holds
 * state (billing per SPT, activity log, dev scenario) and stands in for the DJP calls.
 */
export function useSptPayment() {
  const state = useState<PayState>('kp-spt-payment', () => ({
    billings: {},
    log: [],
    scenario: { ...DEFAULT_SCENARIO },
  }))
  /** US-003 AC-05 + tracking requirement — kept in memory, read in the dev panel. */
  function record(action: PayAction, target: PayTarget, extra: Partial<PayLogEntry> = {}) {
    const entry: PayLogEntry = {
      at: new Date().toISOString(),
      // The mock session carries no user; the real entry names whoever is signed in.
      user: 'Admin Pajak',
      action,
      sptType: target.sptType,
      method: null,
      billingId: null,
      ntpn: null,
      amount: target.amount,
      errorCode: null,
      ...extra,
    }
    state.value.log = [entry, ...state.value.log]
  }

  const billingOf = (sptId: string) => state.value.billings[sptId]

  function store(sptId: string, billing: SptBilling) {
    state.value.billings = { ...state.value.billings, [sptId]: billing }
  }

  /**
   * IFTXR089 List Deposit. Called every time the deposit option is opened — never cached
   * (US-001 BR). Rejects when Coretax cannot be reached, so the caller shows a retry rather
   * than a zero balance (AC-07).
   */
  async function loadDeposits(target: PayTarget, method: PayMethod = 'deposit'): Promise<DepositNtpn[]> {
    await wait(CALL_MS)
    if (state.value.scenario.deposit === 'error') throw new Error('djp_unavailable')
    const list = mockDeposits(state.value.scenario.deposit, target.amount)
    record('deposit_checked', target, { method })
    return list
  }

  function reject(target: PayTarget, code: FileErrorCode, extra: Partial<PayLogEntry>): FileResult {
    record('spt_rejected', target, { ...extra, errorCode: code })
    return { ok: false, code, ...FILE_ERROR[code] }
  }

  /** Option A: file with the deposit; Coretax deducts it. DJP's answer is final (AC-08 / AC-09). */
  async function fileWithDeposit(target: PayTarget): Promise<FileResult> {
    await wait(CALL_MS)
    const { lapor } = state.value.scenario
    if (lapor === 'insufficient') return reject(target, 'DEPOSIT_INSUFFICIENT', { method: 'deposit' })
    if (lapor === 'reject') return reject(target, 'DJP_REJECTED', { method: 'deposit' })
    record('spt_filed', target, { method: 'deposit' })
    return { ok: true, ntte: mockNtte() }
  }

  /** Option B, after the billing is paid (US-003 AC-03 / AC-04). */
  async function fileAfterPayment(target: PayTarget): Promise<FileResult> {
    await wait(CALL_MS)
    const billing = billingOf(target.sptId)
    const extra = { method: billing?.paidVia ?? null, billingId: billing?.id ?? null, ntpn: billing?.ntpn ?? null }
    if (state.value.scenario.lapor === 'reject') return reject(target, 'DJP_REJECTED', extra)
    record('spt_filed', target, extra)
    return { ok: true, ntte: mockNtte() }
  }

  /**
   * IF_PAY_032 Inquiry Billing (US-002 AC-01). The billing already attached to this SPT wins
   * when it still matches; otherwise DJP may know one made elsewhere (scenario), or none.
   */
  async function inquireBilling(target: PayTarget): Promise<SptBilling | null> {
    await wait(CALL_MS)
    const own = billingOf(target.sptId)
    if (own && matchesBilling(own, target)) return own
    const { billing } = state.value.scenario
    if (billing === 'none') return null
    const offset = billing === 'expired' ? -1 : 3
    return {
      id: billing === 'expired' ? '021884530917226' : '021884530917415',
      taxType: target.taxType,
      masa: target.masa,
      amount: target.amount,
      expiresAt: new Date(Date.now() + offset * 86_400_000).toISOString(),
      status: billing === 'expired' ? 'expired' : 'unpaid',
      paidVia: null,
      ntpn: null,
    }
  }

  /** AC-02: take over an unpaid billing found by the inquiry. */
  function reuseBilling(target: PayTarget, billing: SptBilling) {
    store(target.sptId, { ...billing })
    record('billing_reused', target, { billingId: billing.id })
  }

  /** AC-03: a new billing, always for the full amount due. */
  async function createBilling(target: PayTarget): Promise<SptBilling> {
    await wait(CALL_MS)
    const billing: SptBilling = {
      id: mockBillingId(),
      taxType: target.taxType,
      masa: target.masa,
      amount: target.amount,
      expiresAt: new Date(Date.now() + BILLING_VALID_DAYS * 86_400_000).toISOString(),
      status: 'unpaid',
      paidVia: null,
      ntpn: null,
    }
    store(target.sptId, billing)
    record('billing_created', target, { billingId: billing.id })
    return billing
  }

  function markPaid(target: PayTarget, method: PayMethod, ntpn: string) {
    const billing = billingOf(target.sptId)
    if (!billing) return null
    const paid: SptBilling = { ...billing, status: 'paid', paidVia: method, ntpn }
    store(target.sptId, paid)
    record('billing_paid', target, { method, billingId: paid.id, ntpn })
    return paid
  }

  /** IF_PAY_033 Eksekusi Pembayaran — refuses a selection that does not cover the bill (AC-07). */
  async function payBillingWithDeposit(target: PayTarget, selected: DepositNtpn[]) {
    if (!ntpnCoverage(selected, target.amount).isCovered) return null
    await wait(CALL_MS)
    return markPaid(target, 'billing_deposit', mockNtpn())
  }

  /** Mekari Pay calls back with the NTPN once the payment settles (AC-08). */
  function completeMekariPay(target: PayTarget) {
    return markPaid(target, 'mekari_pay', mockNtpn())
  }

  /** AC-10: validate a typed NTPN with DJP; only a valid, matching one is saved. */
  async function submitNtpn(target: PayTarget, raw: string): Promise<{ ok: true } | { ok: false, reason: NtpnReason }> {
    const billing = billingOf(target.sptId)
    if (!isNtpnFormat(raw)) return { ok: false, reason: 'format' }
    await wait(CALL_MS)
    const outcome = state.value.scenario.ntpn
    if (outcome !== 'valid') {
      record('ntpn_rejected', target, { method: 'outside', billingId: billing?.id ?? null, errorCode: outcome })
      return { ok: false, reason: outcome }
    }
    markPaid(target, 'outside', normalizeNtpn(raw))
    return { ok: true }
  }

  /** Dev only: start an SPT's payment over. */
  function reset() {
    state.value = { billings: {}, log: [], scenario: { ...DEFAULT_SCENARIO } }
  }

  return {
    scenario: computed(() => state.value.scenario),
    setScenario: (patch: Partial<PayScenario>) => { state.value.scenario = { ...state.value.scenario, ...patch } },
    log: computed(() => state.value.log),
    billingOf,
    loadDeposits,
    fileWithDeposit,
    fileAfterPayment,
    inquireBilling,
    reuseBilling,
    createBilling,
    payBillingWithDeposit,
    completeMekariPay,
    submitNtpn,
    reset,
  }
}
