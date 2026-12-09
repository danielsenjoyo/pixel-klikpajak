<script setup lang="ts">
import { MpButton, MpIcon, MpSelect, MpText } from '@mekari/pixel3'
import {
  PAY_ACTION_LABEL,
  type BillingScenario,
  type DepositScenario,
  type LaporScenario,
  type NtpnScenario,
  formatDateTime,
} from '~/data/sptPayment'

/**
 * Bayar & Lapor SPT scenarios the seed alone never shows: a short or unreachable deposit,
 * a billing DJP already knows, DJP rejecting at submit, a wrong NTPN, a user who may not file.
 * Also the only place the activity log (US-003 AC-05) is readable in the prototype.
 *
 * Dev-only, same pattern as ErpDevPanel: the SPT page renders it behind `import.meta.dev`,
 * so it is dropped from a production build. Floats, starts closed.
 */
const { scenario, setScenario, log, reset } = useSptPayment()

const DEPOSIT: { value: DepositScenario, label: string }[] = [
  { value: 'enough', label: 'Deposit cukup' },
  { value: 'short', label: 'Deposit kurang' },
  { value: 'empty', label: 'Deposit kosong' },
  { value: 'error', label: 'List Deposit gagal dimuat' },
]
const BILLING: { value: BillingScenario, label: string }[] = [
  { value: 'none', label: 'Belum ada ID Billing' },
  { value: 'existing', label: 'Ada ID Billing yang cocok' },
  { value: 'expired', label: 'ID Billing kedaluwarsa' },
]
const LAPOR: { value: LaporScenario, label: string }[] = [
  { value: 'accept', label: 'DJP menerima' },
  { value: 'insufficient', label: 'Deposit tidak mencukupi (saat lapor)' },
  { value: 'reject', label: 'DJP menolak' },
]
const NTPN: { value: NtpnScenario, label: string }[] = [
  { value: 'valid', label: 'NTPN valid' },
  { value: 'invalid', label: 'NTPN tidak ditemukan' },
  { value: 'unmatched', label: 'NTPN untuk ID Billing lain' },
]

const isOpen = ref(false)
const root = ref<HTMLElement | null>(null)

function onDocumentClick(e: MouseEvent) {
  if (isOpen.value && root.value && !root.value.contains(e.target as Node)) isOpen.value = false
}
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') isOpen.value = false
}
onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div ref="root" class="pay-dev">
    <section v-show="isOpen" id="pay-dev-panel" class="pay-dev__panel" aria-label="Skenario Bayar & Lapor (dev)">
      <MpText size="label-small" weight="semiBold">Skenario Bayar &amp; Lapor (dev only)</MpText>

      <MpSelect id="pay-dev-deposit" :model-value="scenario.deposit" size="sm" is-full-width aria-label="Skenario deposit" @update:model-value="setScenario({ deposit: $event as DepositScenario })">
        <option v-for="s in DEPOSIT" :key="s.value" :value="s.value">{{ s.label }}</option>
      </MpSelect>
      <MpSelect id="pay-dev-billing" :model-value="scenario.billing" size="sm" is-full-width aria-label="Skenario Inquiry Billing" @update:model-value="setScenario({ billing: $event as BillingScenario })">
        <option v-for="s in BILLING" :key="s.value" :value="s.value">{{ s.label }}</option>
      </MpSelect>
      <MpSelect id="pay-dev-lapor" :model-value="scenario.lapor" size="sm" is-full-width aria-label="Skenario respons lapor" @update:model-value="setScenario({ lapor: $event as LaporScenario })">
        <option v-for="s in LAPOR" :key="s.value" :value="s.value">{{ s.label }}</option>
      </MpSelect>
      <MpSelect id="pay-dev-ntpn" :model-value="scenario.ntpn" size="sm" is-full-width aria-label="Skenario validasi NTPN" @update:model-value="setScenario({ ntpn: $event as NtpnScenario })">
        <option v-for="s in NTPN" :key="s.value" :value="s.value">{{ s.label }}</option>
      </MpSelect>
      <MpSelect id="pay-dev-permission" :model-value="scenario.canSubmit ? 'yes' : 'no'" size="sm" is-full-width aria-label="Izin lapor SPT" @update:model-value="setScenario({ canSubmit: $event === 'yes' })">
        <option value="yes">Punya izin lapor SPT</option>
        <option value="no">Tanpa izin lapor SPT</option>
      </MpSelect>

      <MpSelect id="pay-dev-complete" :model-value="scenario.assumeComplete ? 'yes' : 'no'" size="sm" is-full-width aria-label="Kelengkapan SPT" @update:model-value="setScenario({ assumeComplete: $event === 'yes' })">
        <option value="yes">Anggap data SPT lengkap</option>
        <option value="no">Kelengkapan SPT apa adanya</option>
      </MpSelect>

      <MpButton id="pay-dev-reset" variant="secondary" size="sm" @click="reset">Reset pembayaran &amp; log</MpButton>

      <MpText size="label-small" weight="semiBold">Activity log ({{ log.length }})</MpText>
      <ol id="pay-dev-log" class="pay-dev__log">
        <li v-for="(e, i) in log" :key="i">
          <MpText size="label-small">{{ PAY_ACTION_LABEL[e.action] }}<template v-if="e.errorCode"> · {{ e.errorCode }}</template></MpText>
          <MpText size="label-small" color="text.secondary">
            {{ formatDateTime(e.at) }} · {{ e.user }} · {{ e.method ?? '–' }} · {{ e.billingId ?? '–' }} · {{ e.ntpn ?? '–' }}
          </MpText>
        </li>
        <li v-if="!log.length"><MpText size="label-small" color="text.secondary">Belum ada aktivitas.</MpText></li>
      </ol>
    </section>

    <button
      class="kp-icon-btn pay-dev__fab"
      type="button"
      :aria-expanded="isOpen"
      aria-controls="pay-dev-panel"
      aria-label="Skenario Bayar & Lapor (dev only)"
      @click="isOpen = !isOpen"
    >
      <MpIcon :name="isOpen ? 'close' : 'sliders'" size="md" />
    </button>
  </div>
</template>

<style scoped>
.pay-dev {
  position: fixed;
  right: var(--mp-spacing-6);
  bottom: var(--mp-spacing-6);
  /* Above the modal overlay: scenarios are switched while the pop-up is open. */
  z-index: 2000;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--mp-spacing-3);
}

.pay-dev__fab {
  width: 48px;
  height: 48px;
  border-radius: var(--mp-radii-full);
  background: var(--mp-colors-background-neutral-bold);
  color: var(--mp-colors-icon-inverse);
  box-shadow: var(--mp-shadows-lg);
}
.pay-dev__fab:hover {
  background: var(--mp-colors-background-neutral-bold-hovered);
}

.pay-dev__panel {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-2);
  width: 320px;
  max-width: calc(100vw - var(--mp-spacing-10));
  max-height: 70dvh;
  overflow-y: auto;
  padding: var(--mp-spacing-4);
  border: 1px solid var(--mp-colors-border-default);
  border-radius: var(--mp-radii-md);
  background: var(--mp-colors-background-stage);
  box-shadow: var(--mp-shadows-lg);
}

.pay-dev__log {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
.pay-dev__log li {
  display: flex;
  flex-direction: column;
}
</style>
