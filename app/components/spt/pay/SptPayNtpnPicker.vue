<script setup lang="ts">
import { MpCheckbox, MpText } from '@mekari/pixel3'
import { type DepositNtpn, formatDate, ntpnCoverage } from '~/data/sptPayment'
import { formatRp } from '~/utils/currency'

/**
 * Deposit NTPNs to pay an ID Billing with (US-002 AC-05…07). More than one can be ticked:
 * List Deposit returns one entry per NTPN and a single one often does not cover the bill.
 * The running total and the shortfall sit under the list, so "why can't I continue" is
 * answered on the same screen.
 */
const props = defineProps<{
  deposits: DepositNtpn[]
  /** Selected NTPNs. */
  modelValue: string[]
  /** The billing amount. */
  due: number
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()

const selected = computed(() => props.deposits.filter(d => props.modelValue.includes(d.ntpn)))
const coverage = computed(() => ntpnCoverage(selected.value, props.due))

function toggle(ntpn: string, isChecked: boolean) {
  const rest = props.modelValue.filter(x => x !== ntpn)
  emit('update:modelValue', isChecked ? [...rest, ntpn] : rest)
}
</script>

<template>
  <div class="spt-ntpn">
    <ul class="spt-ntpn__list" aria-label="Daftar NTPN deposit">
      <li v-for="d in deposits" :key="d.ntpn" class="spt-ntpn__row">
        <MpCheckbox
          :id="`spt-ntpn-${d.ntpn}`"
          :is-checked="modelValue.includes(d.ntpn)"
          @change="toggle(d.ntpn, $event)"
        >
          {{ d.ntpn }}
        </MpCheckbox>
        <MpText size="label-small" color="text.secondary">Disetor {{ formatDate(d.paidAt) }}</MpText>
        <MpText size="label" class="spt-ntpn__amount">{{ formatRp(d.balance) }}</MpText>
      </li>
    </ul>

    <dl class="spt-ntpn__total">
      <div class="spt-ntpn__total-row">
        <dt><MpText size="label" color="text.secondary">Deposit terpilih</MpText></dt>
        <dd><MpText id="spt-ntpn-total" size="label" weight="semiBold">{{ formatRp(coverage.total) }} dari {{ formatRp(due) }}</MpText></dd>
      </div>
      <div v-if="modelValue.length && !coverage.isCovered" class="spt-ntpn__total-row">
        <dt><MpText size="label" color="text.secondary">Kekurangan</MpText></dt>
        <dd><MpText id="spt-ntpn-shortfall" size="label" weight="semiBold" color="text.danger">{{ formatRp(coverage.shortfall) }}</MpText></dd>
      </div>
    </dl>
  </div>
</template>

<style>
/* Rendered inside a teleported modal — unscoped (CLAUDE.md Pixel rule 4). */
.spt-ntpn {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-3);
}

.spt-ntpn__list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  border: 1px solid var(--mp-colors-border-default);
  border-radius: var(--mp-radii-md);
  list-style: none;
}

.spt-ntpn__row {
  display: grid;
  grid-template-columns: 1fr auto auto;
  align-items: center;
  gap: var(--mp-spacing-4);
  padding: var(--mp-spacing-3) var(--mp-spacing-4);
}
.spt-ntpn__row + .spt-ntpn__row {
  border-top: 1px solid var(--mp-colors-border-default);
}

.spt-ntpn__amount {
  text-align: right;
}

.spt-ntpn__total {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-1);
  margin: 0;
}

.spt-ntpn__total-row {
  display: flex;
  justify-content: space-between;
  gap: var(--mp-spacing-4);
}
.spt-ntpn__total-row dd {
  margin: 0;
}
</style>
