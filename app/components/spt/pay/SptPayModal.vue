<script setup lang="ts">
import {
  MpBadge,
  MpBanner,
  MpBannerDescription,
  MpBannerIcon,
  MpBannerTitle,
  MpButton,
  MpCheckbox,
  MpFormControl,
  MpFormErrorMessage,
  MpFormLabel,
  MpInput,
  MpModal,
  MpModalBody,
  MpModalCloseButton,
  MpModalContent,
  MpModalFooter,
  MpModalHeader,
  MpModalOverlay,
  MpSpinner,
  MpText,
  toast,
} from '@mekari/pixel3'
import type { FileResult, PayTarget } from '~/composables/useSptPayment'
import {
  DEPOSIT_LOAD_ERROR,
  NTPN_ERROR,
  NTPN_LENGTH,
  PAY_METHOD_LABEL,
  type DepositNtpn,
  type NtpnReason,
  type SptBilling,
  allocateNtpn,
  depositCheck,
  formatBillingId,
  formatDateTime,
  isPaidFor,
  matchesBilling,
  ntpnCoverage,
} from '~/data/sptPayment'
import { formatRp } from '~/utils/currency'

/**
 * Bayar & Lapor SPT — the pop-up behind the button on an SPT Kurang Bayar.
 * PRD "Pay & File SPT Kurang Bayar via Coretax Deposit / ID Billing".
 *
 *   method → deposit            (A: check deposit, then pay and file in one click)
 *          → billing → result   (B: get an ID Billing, pay it, then Lapor SPT)
 *
 * Takes the SPT as plain props (type, masa, amount) so SPT Masa PPN / Unifikasi / 21-26 can
 * mount the same pop-up once their Induk pages exist. Rules come from `data/sptPayment.ts`.
 *
 * Mounted per open (CLAUDE.md: MpModal ignores `is-open` turning false). A billing outlives
 * the pop-up: reopening lands where the payment stands.
 */
const props = defineProps<{
  target: PayTarget
  /** "SPT Tahunan Badan 01-12/2025". */
  sptLabel: string
  /** The SPT's NPWP — deposit is per NPWP, never per logged-in group (PRD edge cases). */
  npwp: string
  companyName: string
}>()
const emit = defineEmits<{
  close: []
  /** Option A: DJP accepted the return, paid from deposit. */
  filed: [ntte: string]
  /** Option B: the billing is paid; hand over to the Lapor SPT confirmation. */
  lapor: []
  /** Leave for Mekari Pay with the ID Billing pre-filled. */
  mekariPay: []
}>()

const pay = useSptPayment()

type Step = 'method' | 'deposit' | 'billing' | 'result'
type Method = 'deposit' | 'billing'

const own = pay.billingOf(props.target.sptId)
const step = ref<Step>(
  isPaidFor(own, props.target.amount)
    ? 'result'
    : own && own.status === 'unpaid' && matchesBilling(own, props.target) ? 'billing' : 'method',
)
const method = ref<Method>('deposit')

const isOpen = ref(false)
onMounted(() => {
  isOpen.value = true
  if (step.value === 'billing') inquire()
})

function close() {
  isOpen.value = false
  emit('close')
}

const title = computed(() => ({
  method: 'Bayar & Lapor SPT',
  deposit: 'Bayar menggunakan Deposit Pajak di Coretax',
  billing: 'Bayar dengan ID Billing',
  result: 'Pembayaran berhasil',
}[step.value]))

function next() {
  if (method.value === 'deposit') openDeposit()
  else openBilling()
}

// ── A · Deposit ──────────────────────────────────────────────────────────────
type LoadPhase = 'loading' | 'ready' | 'error'

const depositPhase = ref<LoadPhase>('loading')
const deposits = ref<DepositNtpn[]>([])
const check = computed(() => depositCheck(deposits.value, props.target.amount))
const isDeclared = ref(false)
const isFiling = ref(false)
const fileError = ref<Extract<FileResult, { ok: false }> | null>(null)

/** US-001 BR: checked on every entry, never from a cached balance. */
async function loadDeposit() {
  depositPhase.value = 'loading'
  fileError.value = null
  try {
    deposits.value = await pay.loadDeposits(props.target)
    depositPhase.value = 'ready'
  }
  catch {
    deposits.value = []
    depositPhase.value = 'error'
  }
}

function openDeposit() {
  step.value = 'deposit'
  isDeclared.value = false
  loadDeposit()
}

const canFile = computed(() => depositPhase.value === 'ready' && check.value.isEnough && isDeclared.value)

async function fileWithDeposit() {
  if (!canFile.value) return
  isFiling.value = true
  fileError.value = null
  const result = await pay.fileWithDeposit(props.target)
  isFiling.value = false
  if (result.ok) {
    isOpen.value = false
    emit('filed', result.ntte)
    return
  }
  // AC-09: the SPT stays Kurang Bayar; the way forward is ID Billing.
  fileError.value = result
}

// ── B · ID Billing ───────────────────────────────────────────────────────────
type BillingPhase = 'loading' | 'none' | 'found' | 'expired' | 'active'
type PayWay = 'deposit' | 'mekari' | 'outside'

const billingPhase = ref<BillingPhase>('loading')
/** What Inquiry Billing returned, before the user takes it over. */
const candidate = ref<SptBilling | null>(null)
const billing = computed(() => pay.billingOf(props.target.sptId))
const isCreating = ref(false)
const payWay = ref<PayWay>('deposit')

/** US-002 AC-01: look for an unpaid billing with the same tax type, period and amount first. */
async function inquire() {
  billingPhase.value = 'loading'
  const found = await pay.inquireBilling(props.target)
  candidate.value = found
  if (!found) billingPhase.value = 'none'
  else if (found.status === 'expired') billingPhase.value = 'expired'
  else if (billing.value?.id === found.id) activate()
  else billingPhase.value = 'found'
}

function openBilling() {
  step.value = 'billing'
  inquire()
}

function activate() {
  billingPhase.value = 'active'
  choosePayWay('deposit')
}

function reuse() {
  if (!candidate.value) return
  pay.reuseBilling(props.target, candidate.value)
  activate()
}

async function create() {
  isCreating.value = true
  await pay.createBilling(props.target)
  isCreating.value = false
  toast.notify({ id: 'toast-spt-billing-created', variant: 'success', title: 'ID Billing berhasil dibuat.' })
  activate()
}

async function copyBilling() {
  if (!billing.value) return
  try {
    await navigator.clipboard.writeText(billing.value.id)
    toast.notify({ id: 'toast-spt-billing-copied', variant: 'success', title: 'ID Billing disalin' })
  }
  catch {
    toast.notify({ id: 'toast-spt-billing-copy-failed', variant: 'error', title: 'ID Billing tidak dapat disalin. Salin manual dari layar.' })
  }
}

// B1 — deposit NTPNs
const ntpnPhase = ref<LoadPhase>('loading')
const ntpnList = ref<DepositNtpn[]>([])
const picked = ref<string[]>([])
const isConfirming = ref(false)
const isPaying = ref(false)
const pickedDeposits = computed(() => ntpnList.value.filter(d => picked.value.includes(d.ntpn)))
const coverage = computed(() => ntpnCoverage(pickedDeposits.value, props.target.amount))
const allocation = computed(() => allocateNtpn(pickedDeposits.value, props.target.amount))

async function loadNtpn() {
  ntpnPhase.value = 'loading'
  picked.value = []
  try {
    ntpnList.value = await pay.loadDeposits(props.target, 'billing_deposit')
    ntpnPhase.value = 'ready'
  }
  catch {
    ntpnList.value = []
    ntpnPhase.value = 'error'
  }
}

function choosePayWay(way: string) {
  payWay.value = way as PayWay
  isConfirming.value = false
  ntpnReason.value = null
  if (way === 'deposit') loadNtpn()
}

/** US-002 BR: paying from deposit spends the customer's funds — always an explicit confirmation. */
async function payWithDeposit() {
  isPaying.value = true
  const paid = await pay.payBillingWithDeposit(props.target, pickedDeposits.value)
  isPaying.value = false
  if (paid) step.value = 'result'
}

// B3 — paid outside Mekari Pay
const ntpnInput = ref('')
const ntpnReason = ref<NtpnReason | null>(null)
const isValidating = ref(false)

async function validateNtpn() {
  isValidating.value = true
  ntpnReason.value = null
  const result = await pay.submitNtpn(props.target, ntpnInput.value)
  isValidating.value = false
  if (result.ok) step.value = 'result'
  else ntpnReason.value = result.reason
}

function back() {
  if (step.value === 'billing' && isConfirming.value) { isConfirming.value = false; return }
  step.value = 'method'
}

/** AC-06 / AC-09: a short or rejected deposit hands the whole amount to ID Billing. */
function switchToBilling() {
  method.value = 'billing'
  openBilling()
}
</script>

<template>
  <MpModal id="spt-pay" :is-open="isOpen" size="md" @close="close">
    <MpModalOverlay />
    <MpModalContent>
      <MpModalHeader>
        {{ title }}
        <MpModalCloseButton id="spt-pay-close" />
      </MpModalHeader>

      <MpModalBody>
        <div class="spt-pay">
          <!-- What is being paid — the same on every step. -->
          <dl v-if="step !== 'result'" class="spt-pay__facts">
            <div class="spt-pay__row">
              <dt><MpText size="label" color="text.secondary">SPT</MpText></dt>
              <dd><MpText size="label">{{ sptLabel }}</MpText></dd>
            </div>
            <div class="spt-pay__row">
              <dt><MpText size="label" color="text.secondary">NPWP</MpText></dt>
              <dd><MpText size="label">{{ npwp }} · {{ companyName }}</MpText></dd>
            </div>
            <div class="spt-pay__row">
              <dt><MpText size="label" color="text.secondary">Jumlah kurang bayar</MpText></dt>
              <dd><MpText id="spt-pay-due" size="label" weight="semiBold">{{ formatRp(target.amount) }}</MpText></dd>
            </div>
          </dl>

          <!-- ── Pilih metode (US-001 AC-03) ── -->
          <template v-if="step === 'method'">
            <MpText size="label" color="text.secondary">Pilih cara melunasi kurang bayar sebelum SPT dilaporkan.</MpText>
            <div class="spt-pay__options" role="radiogroup" aria-label="Metode pembayaran">
              <SptPayOption
                id="spt-pay-method-deposit"
                name="spt-pay-method"
                value="deposit"
                :selected="method"
                title="Bayar menggunakan Deposit Pajak di Coretax"
                @select="method = 'deposit'"
              >
                <MpText size="label-small" color="text.secondary">
                  Saldo deposit diperiksa dulu. Jika cukup, SPT langsung dilaporkan dan Coretax memotong deposit.
                </MpText>
              </SptPayOption>
              <SptPayOption
                id="spt-pay-method-billing"
                name="spt-pay-method"
                value="billing"
                :selected="method"
                title="Bayar dengan ID Billing"
                @select="method = 'billing'"
              >
                <MpText size="label-small" color="text.secondary">
                  Bayar ID Billing dengan deposit, Mekari Pay, atau di luar Mekari Pay, lalu lapor SPT.
                </MpText>
              </SptPayOption>
            </div>
          </template>

          <!-- ── A · Deposit (US-001 AC-04…09) ── -->
          <template v-else-if="step === 'deposit'">
            <p v-if="depositPhase === 'loading'" class="spt-pay__loading">
              <MpSpinner id="spt-pay-deposit-spinner" size="sm" />
              <MpText as="span" size="body-small" color="text.secondary">Memeriksa deposit di Coretax…</MpText>
            </p>

            <!-- AC-07: a failed load shows no figure at all, so it cannot read as "deposit kosong". -->
            <template v-else-if="depositPhase === 'error'">
              <MpBanner id="spt-pay-deposit-error" key="deposit-error" variant="danger">
                <MpBannerIcon id="spt-pay-deposit-error-icon" />
                <MpBannerTitle id="spt-pay-deposit-error-title">Deposit belum bisa diperiksa</MpBannerTitle>
                <MpBannerDescription id="spt-pay-deposit-error-desc">{{ DEPOSIT_LOAD_ERROR }}</MpBannerDescription>
              </MpBanner>
              <div class="spt-pay__inline-actions">
                <MpButton id="spt-pay-deposit-retry" variant="secondary" left-icon="refresh" @click="loadDeposit">Coba lagi</MpButton>
                <MpButton id="spt-pay-deposit-to-billing" variant="textLink" @click="switchToBilling">Bayar dengan ID Billing</MpButton>
              </div>
            </template>

            <template v-else>
              <dl class="spt-pay__calc">
                <div class="spt-pay__row">
                  <dt><MpText size="label">Total deposit tersedia</MpText></dt>
                  <dd><MpText id="spt-pay-deposit-total" size="label">{{ formatRp(check.total) }}</MpText></dd>
                </div>
                <div class="spt-pay__row">
                  <dt><MpText size="label">Jumlah kurang bayar</MpText></dt>
                  <dd><MpText size="label">{{ formatRp(check.due) }}</MpText></dd>
                </div>
                <div v-if="check.isEnough" class="spt-pay__row spt-pay__row--total">
                  <dt><MpText size="label" weight="semiBold">Sisa deposit setelah bayar</MpText></dt>
                  <dd><MpText id="spt-pay-deposit-after" size="label" weight="semiBold">{{ formatRp(check.after) }}</MpText></dd>
                </div>
                <div v-else class="spt-pay__row spt-pay__row--total">
                  <dt><MpText size="label" weight="semiBold">Kekurangan deposit</MpText></dt>
                  <dd><MpText id="spt-pay-deposit-shortfall" size="label" weight="semiBold" color="text.danger">{{ formatRp(check.shortfall) }}</MpText></dd>
                </div>
              </dl>

              <!-- AC-06: short → no partial payment; the full amount goes to ID Billing. -->
              <template v-if="!check.isEnough">
                <MpBanner id="spt-pay-deposit-short" key="deposit-short" variant="warning">
                  <MpBannerIcon id="spt-pay-deposit-short-icon" />
                  <MpBannerTitle id="spt-pay-deposit-short-title">Deposit tidak mencukupi</MpBannerTitle>
                  <MpBannerDescription id="spt-pay-deposit-short-desc">
                    Deposit harus menutup seluruh kurang bayar. Deposit dan ID Billing tidak dapat digabung untuk satu SPT,
                    jadi lunasi seluruh {{ formatRp(check.due) }} dengan ID Billing.
                  </MpBannerDescription>
                </MpBanner>
                <div class="spt-pay__inline-actions">
                  <MpButton id="spt-pay-deposit-to-billing" variant="textLink" @click="switchToBilling">Bayar dengan ID Billing</MpButton>
                </div>
              </template>

              <template v-else>
                <!-- AC-09: DJP's answer at submit is final. -->
                <template v-if="fileError">
                  <MpBanner id="spt-pay-file-error" :key="`file-${fileError.code}`" variant="danger">
                    <MpBannerIcon id="spt-pay-file-error-icon" />
                    <MpBannerTitle id="spt-pay-file-error-title">{{ fileError.title }}</MpBannerTitle>
                    <MpBannerDescription id="spt-pay-file-error-desc">{{ fileError.description }}</MpBannerDescription>
                  </MpBanner>
                  <div class="spt-pay__inline-actions">
                    <MpButton id="spt-pay-file-recheck" variant="secondary" left-icon="refresh" @click="loadDeposit">Periksa deposit lagi</MpButton>
                    <MpButton id="spt-pay-file-to-billing" variant="textLink" @click="switchToBilling">Bayar dengan ID Billing</MpButton>
                  </div>
                </template>

                <p class="spt-pay__statement">
                  Dengan menyadari sepenuhnya akan segala akibatnya termasuk sanksi-sanksi sesuai dengan ketentuan
                  perundang-undangan yang berlaku, saya menyatakan bahwa apa yang telah saya beritahukan di atas
                  beserta lampiran-lampirannya adalah benar, lengkap dan jelas.
                </p>
                <MpCheckbox id="spt-pay-agree" :is-checked="isDeclared" @change="isDeclared = $event">
                  Saya menyatakan data SPT benar, lengkap dan jelas, dan setuju deposit dipotong {{ formatRp(check.due) }}
                </MpCheckbox>
              </template>
            </template>
          </template>

          <!-- ── B · ID Billing (US-002) ── -->
          <template v-else-if="step === 'billing'">
            <p v-if="billingPhase === 'loading'" class="spt-pay__loading">
              <MpSpinner id="spt-pay-billing-spinner" size="sm" />
              <MpText as="span" size="body-small" color="text.secondary">Memeriksa ID Billing yang belum dibayar…</MpText>
            </p>

            <MpText v-else-if="billingPhase === 'none'" size="label">
              Belum ada ID Billing untuk kurang bayar ini. Buat ID Billing sebesar {{ formatRp(target.amount) }} untuk melanjutkan.
            </MpText>

            <!-- AC-02 / AC-11: what Inquiry Billing found, before it is taken over. -->
            <template v-else-if="(billingPhase === 'found' || billingPhase === 'expired') && candidate">
              <MpText size="label">
                {{ billingPhase === 'found'
                  ? 'Ada ID Billing yang belum dibayar untuk jenis pajak, masa pajak, dan jumlah yang sama. Gunakan ID Billing ini agar tidak terbuat ganda.'
                  : 'ID Billing untuk kurang bayar ini sudah kedaluwarsa dan tidak dapat dibayar. Buat ID Billing baru untuk melanjutkan.' }}
              </MpText>
              <dl class="spt-pay__billing">
                <div class="spt-pay__row">
                  <dt><MpText size="label" color="text.secondary">ID Billing</MpText></dt>
                  <dd class="spt-pay__with-badge">
                    <MpText size="label" weight="semiBold">{{ formatBillingId(candidate.id) }}</MpText>
                    <MpBadge for="tableStatus" :type="billingPhase === 'expired' ? 'critical' : 'warning'">
                      {{ billingPhase === 'expired' ? 'Kedaluwarsa' : 'Siap dibayar' }}
                    </MpBadge>
                  </dd>
                </div>
                <div class="spt-pay__row">
                  <dt><MpText size="label" color="text.secondary">Jumlah yang dibayar</MpText></dt>
                  <dd><MpText size="label">{{ formatRp(candidate.amount) }}</MpText></dd>
                </div>
                <div class="spt-pay__row">
                  <dt><MpText size="label" color="text.secondary">Tanggal expired</MpText></dt>
                  <dd><MpText size="label">{{ formatDateTime(candidate.expiresAt) }}</MpText></dd>
                </div>
              </dl>
            </template>

            <template v-else-if="billingPhase === 'active' && billing">
              <dl class="spt-pay__billing">
                <div class="spt-pay__row">
                  <dt><MpText size="label" color="text.secondary">ID Billing</MpText></dt>
                  <dd class="spt-pay__with-badge">
                    <MpText id="spt-pay-billing-id" size="label" weight="semiBold">{{ formatBillingId(billing.id) }}</MpText>
                    <MpButton id="spt-pay-billing-copy" variant="tertiary" size="sm" left-icon="copy" @click="copyBilling">Salin</MpButton>
                  </dd>
                </div>
                <div class="spt-pay__row">
                  <dt><MpText size="label" color="text.secondary">Jenis pajak · Masa pajak</MpText></dt>
                  <dd><MpText size="label">{{ billing.taxType }} · {{ billing.masa }}</MpText></dd>
                </div>
                <div class="spt-pay__row">
                  <dt><MpText size="label" color="text.secondary">Jumlah yang dibayar</MpText></dt>
                  <dd><MpText size="label">{{ formatRp(billing.amount) }}</MpText></dd>
                </div>
                <div class="spt-pay__row">
                  <dt><MpText size="label" color="text.secondary">Tanggal expired</MpText></dt>
                  <dd><MpText size="label">{{ formatDateTime(billing.expiresAt) }}</MpText></dd>
                </div>
              </dl>

              <!-- AC-06: explicit confirmation before deposit is spent. -->
              <template v-if="isConfirming">
                <MpText as="h3" size="label" weight="semiBold">Konfirmasi pembayaran dengan deposit</MpText>
                <dl class="spt-pay__calc">
                  <div v-for="a in allocation" :key="a.ntpn" class="spt-pay__row">
                    <dt><MpText size="label">NTPN {{ a.ntpn }}</MpText></dt>
                    <dd><MpText size="label">{{ formatRp(a.used) }}</MpText></dd>
                  </div>
                  <div class="spt-pay__row spt-pay__row--total">
                    <dt><MpText size="label" weight="semiBold">Total dibayar dari deposit</MpText></dt>
                    <dd><MpText id="spt-pay-confirm-total" size="label" weight="semiBold">{{ formatRp(target.amount) }}</MpText></dd>
                  </div>
                </dl>
                <MpText size="label-small" color="text.secondary">
                  Deposit yang sudah dipakai untuk membayar ID Billing tidak dapat dikembalikan dari Klikpajak.
                </MpText>
              </template>

              <template v-else>
                <MpText as="h3" size="label" weight="semiBold">Cara membayar ID Billing</MpText>
                <div class="spt-pay__options" role="radiogroup" aria-label="Cara membayar ID Billing">
                  <SptPayOption
                    id="spt-pay-way-deposit"
                    name="spt-pay-way"
                    value="deposit"
                    :selected="payWay"
                    title="Gunakan deposit"
                    @select="choosePayWay"
                  >
                    <MpText size="label-small" color="text.secondary">Pilih satu atau beberapa NTPN deposit di Coretax.</MpText>
                  </SptPayOption>
                  <SptPayOption
                    id="spt-pay-way-mekari"
                    name="spt-pay-way"
                    value="mekari"
                    :selected="payWay"
                    title="Bayar via Mekari Pay"
                    @select="choosePayWay"
                  >
                    <MpText size="label-small" color="text.secondary">ID Billing terisi otomatis. Setelah bayar, Anda kembali ke SPT ini.</MpText>
                  </SptPayOption>
                  <SptPayOption
                    id="spt-pay-way-outside"
                    name="spt-pay-way"
                    value="outside"
                    :selected="payWay"
                    title="Bayar di luar Mekari Pay"
                    @select="choosePayWay"
                  >
                    <MpText size="label-small" color="text.secondary">Bayar di bank atau kanal lain, lalu masukkan NTPN-nya di sini.</MpText>
                  </SptPayOption>
                </div>

                <!-- B1 -->
                <template v-if="payWay === 'deposit'">
                  <p v-if="ntpnPhase === 'loading'" class="spt-pay__loading">
                    <MpSpinner id="spt-pay-ntpn-spinner" size="sm" />
                    <MpText as="span" size="body-small" color="text.secondary">Mengambil daftar NTPN deposit…</MpText>
                  </p>
                  <template v-else-if="ntpnPhase === 'error'">
                    <MpBanner id="spt-pay-ntpn-error" key="ntpn-error" variant="danger">
                      <MpBannerIcon id="spt-pay-ntpn-error-icon" />
                      <MpBannerDescription id="spt-pay-ntpn-error-desc">{{ DEPOSIT_LOAD_ERROR }} Cara bayar lain tetap bisa dipakai.</MpBannerDescription>
                    </MpBanner>
                    <div class="spt-pay__inline-actions">
                      <MpButton id="spt-pay-ntpn-retry" variant="secondary" left-icon="refresh" @click="loadNtpn">Coba lagi</MpButton>
                    </div>
                  </template>
                  <MpText v-else-if="!ntpnList.length" id="spt-pay-ntpn-empty" size="label" color="text.secondary">
                    Tidak ada deposit yang masih dapat digunakan di Coretax. Pilih cara bayar lain.
                  </MpText>
                  <SptPayNtpnPicker v-else v-model="picked" :deposits="ntpnList" :due="target.amount" />
                </template>

                <!-- B3 (AC-09 / AC-10) -->
                <template v-else-if="payWay === 'outside'">
                  <ol class="spt-pay__steps">
                    <li>Salin ID Billing di atas.</li>
                    <li>Bayar di bank, ATM, internet banking, atau kanal pembayaran pajak lain sebelum tanggal expired.</li>
                    <li>Masukkan NTPN dari bukti penerimaan negara di bawah ini.</li>
                  </ol>
                  <MpFormControl id="spt-pay-ntpn-control" :is-invalid="!!ntpnReason">
                    <MpFormLabel>NTPN</MpFormLabel>
                    <MpInput
                      id="spt-pay-ntpn-input"
                      :model-value="ntpnInput"
                      placeholder="Masukkan NTPN"
                      :maxlength="NTPN_LENGTH"
                      :is-disabled="isValidating"
                      :is-invalid="!!ntpnReason"
                      is-full-width
                      @update:model-value="ntpnInput = String($event ?? ''); ntpnReason = null"
                    />
                    <MpFormErrorMessage v-if="ntpnReason">{{ NTPN_ERROR[ntpnReason] }}</MpFormErrorMessage>
                  </MpFormControl>
                </template>
              </template>
            </template>
          </template>

          <!-- ── NTPN diterima (US-003 AC-01) ── -->
          <template v-else-if="billing">
            <MpBanner id="spt-pay-paid" key="paid" variant="success">
              <MpBannerIcon id="spt-pay-paid-icon" />
              <MpBannerTitle id="spt-pay-paid-title">Kurang bayar sudah lunas</MpBannerTitle>
              <MpBannerDescription id="spt-pay-paid-desc">
                NTPN sudah diterima. Lanjutkan dengan Lapor SPT untuk menyampaikan {{ sptLabel }} ke DJP.
              </MpBannerDescription>
            </MpBanner>
            <dl class="spt-pay__billing">
              <div class="spt-pay__row">
                <dt><MpText size="label" color="text.secondary">NTPN</MpText></dt>
                <dd><MpText id="spt-pay-paid-ntpn" size="label" weight="semiBold">{{ billing.ntpn }}</MpText></dd>
              </div>
              <div class="spt-pay__row">
                <dt><MpText size="label" color="text.secondary">ID Billing</MpText></dt>
                <dd><MpText size="label">{{ formatBillingId(billing.id) }}</MpText></dd>
              </div>
              <div class="spt-pay__row">
                <dt><MpText size="label" color="text.secondary">Jumlah yang dibayar</MpText></dt>
                <dd><MpText size="label">{{ formatRp(billing.amount) }}</MpText></dd>
              </div>
              <div v-if="billing.paidVia" class="spt-pay__row">
                <dt><MpText size="label" color="text.secondary">Dibayar dengan</MpText></dt>
                <dd><MpText size="label">{{ PAY_METHOD_LABEL[billing.paidVia] }}</MpText></dd>
              </div>
            </dl>
          </template>
        </div>
      </MpModalBody>

      <MpModalFooter>
        <div class="spt-pay__actions">
          <template v-if="step === 'method'">
            <MpButton id="spt-pay-cancel" variant="ghost" @click="close">Batalkan</MpButton>
            <MpButton id="spt-pay-next" @click="next">Lanjutkan</MpButton>
          </template>

          <template v-else-if="step === 'deposit'">
            <MpButton id="spt-pay-back" variant="ghost" :is-disabled="isFiling" @click="back">Kembali</MpButton>
            <MpButton id="spt-pay-file" :is-disabled="!canFile || isFiling" :is-loading="isFiling" @click="fileWithDeposit">
              Bayar &amp; Lapor
            </MpButton>
          </template>

          <template v-else-if="step === 'billing'">
            <MpButton id="spt-pay-back" variant="ghost" :is-disabled="isPaying || isValidating || isCreating" @click="back">Kembali</MpButton>
            <MpButton v-if="billingPhase === 'none'" id="spt-pay-create" :is-loading="isCreating" :is-disabled="isCreating" @click="create">
              Buat ID Billing
            </MpButton>
            <MpButton v-else-if="billingPhase === 'found'" id="spt-pay-reuse" @click="reuse">Gunakan ID Billing ini</MpButton>
            <MpButton v-else-if="billingPhase === 'expired'" id="spt-pay-create" :is-loading="isCreating" :is-disabled="isCreating" @click="create">
              Buat ID Billing baru
            </MpButton>
            <template v-else-if="billingPhase === 'active'">
              <MpButton v-if="isConfirming" id="spt-pay-confirm" :is-loading="isPaying" :is-disabled="isPaying" @click="payWithDeposit">
                Bayar {{ formatRp(target.amount) }}
              </MpButton>
              <MpButton v-else-if="payWay === 'deposit'" id="spt-pay-continue" :is-disabled="!coverage.isCovered" @click="isConfirming = true">
                Lanjutkan
              </MpButton>
              <MpButton v-else-if="payWay === 'mekari'" id="spt-pay-mekari" right-icon="newtab" @click="emit('mekariPay')">
                Lanjutkan ke Mekari Pay
              </MpButton>
              <MpButton
                v-else
                id="spt-pay-validate"
                :is-loading="isValidating"
                :is-disabled="!ntpnInput.trim() || isValidating"
                @click="validateNtpn"
              >
                Validasi NTPN
              </MpButton>
            </template>
          </template>

          <template v-else>
            <MpButton id="spt-pay-later" variant="ghost" @click="close">Nanti saja</MpButton>
            <MpButton id="spt-pay-lapor" @click="emit('lapor')">Lapor SPT</MpButton>
          </template>
        </div>
      </MpModalFooter>
    </MpModalContent>
  </MpModal>
</template>

<style>
/* Modal content is teleported — unscoped (CLAUDE.md Pixel rule 4). */
.spt-pay {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-4);
}

.spt-pay__facts,
.spt-pay__billing,
.spt-pay__calc {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-2);
  margin: 0;
  padding: var(--mp-spacing-3) var(--mp-spacing-4);
  border-radius: var(--mp-radii-md);
}

.spt-pay__facts {
  background: var(--mp-colors-background-neutral);
}

.spt-pay__billing,
.spt-pay__calc {
  border: 1px solid var(--mp-colors-border-default);
}

.spt-pay__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mp-spacing-4);
}
.spt-pay__row dt {
  flex: 0 0 auto;
}
.spt-pay__row dd {
  margin: 0;
  text-align: right;
}

.spt-pay__row--total {
  padding-top: var(--mp-spacing-2);
  border-top: 1px solid var(--mp-colors-border-default);
}

.spt-pay__with-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--mp-spacing-2);
}

.spt-pay__options {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-3);
}

.spt-pay__loading {
  display: flex;
  align-items: center;
  gap: var(--mp-spacing-2);
  margin: 0;
}

.spt-pay__inline-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--mp-spacing-4);
}

.spt-pay__statement {
  margin: 0;
  padding: var(--mp-spacing-3);
  border-radius: var(--mp-radii-sm);
  background: var(--mp-colors-background-neutral-subtle);
  color: var(--mp-colors-text-default);
  font-size: var(--mp-font-sizes-sm);
  line-height: var(--mp-line-heights-lg);
}

.spt-pay__steps {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-1);
  margin: 0;
  padding-left: var(--mp-spacing-6);
  color: var(--mp-colors-text-default);
  font-size: var(--mp-font-sizes-md);
  line-height: var(--mp-line-heights-md);
}

.spt-pay__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--mp-spacing-2);
  width: 100%;
}
</style>
