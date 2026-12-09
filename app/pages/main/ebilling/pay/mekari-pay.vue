<script setup lang="ts">
import { MpBanner, MpBannerDescription, MpButton, MpFormControl, MpFormLabel, MpInput, MpText } from '@mekari/pixel3'
import { SINCE_VERSION, type SptPayType, SPT_PAY_TYPE, formatDateTime } from '~/data/sptPayment'
import { formatRp } from '~/utils/currency'

/**
 * Stand-in for the Mekari Pay hand-off (PRD US-002 AC-08): the user arrives with the ID
 * Billing pre-filled, pays, and is returned to the SPT they came from with the NTPN.
 * Not a port of Mekari Pay — one screen, enough to show the round trip and its callback.
 */
definePageMeta({ layout: 'blank' })
useHead({ title: 'Bayar ID Billing · Mekari Pay (simulasi)' })

const route = useRoute()
const { has } = usePrototypeVersion()
const pay = useSptPayment()

const sptId = String(route.query.spt ?? '')
const sptType = (String(route.query.type ?? 'TAHUNAN_BADAN') in SPT_PAY_TYPE ? route.query.type : 'TAHUNAN_BADAN') as SptPayType
/** Where the callback returns to — only ever a path inside this app. */
const returnTo = computed(() => {
  const to = String(route.query.return ?? '')
  return to.startsWith('/main/') ? to : '/main/home'
})

const billing = computed(() => pay.billingOf(sptId))
const isPaying = ref(false)

async function payNow() {
  if (!billing.value) return
  isPaying.value = true
  await new Promise(resolve => setTimeout(resolve, 900))
  pay.completeMekariPay({
    sptId,
    sptType,
    taxType: billing.value.taxType,
    masa: billing.value.masa,
    amount: billing.value.amount,
  })
  await navigateTo({ path: returnTo.value, query: { pay: 'done' } })
}

const cancel = () => navigateTo({ path: returnTo.value, query: { pay: 'open' } })
</script>

<template>
  <KpNotPorted v-if="!has(SINCE_VERSION)" />
  <main v-else class="mekari-pay">
    <div class="mekari-pay__card">
      <MpText as="h1" size="h2" weight="semiBold">Bayar ID Billing</MpText>
      <MpBanner id="mekari-pay-sim" variant="info" is-inline>
        <MpBannerDescription>Simulasi Mekari Pay untuk prototipe. Tidak ada pembayaran yang benar-benar dilakukan.</MpBannerDescription>
      </MpBanner>

      <template v-if="billing && billing.status === 'unpaid'">
        <MpFormControl id="mekari-pay-billing-control">
          <MpFormLabel>ID Billing</MpFormLabel>
          <MpInput id="mekari-pay-billing" :model-value="billing.id" is-read-only is-full-width />
        </MpFormControl>
        <dl class="mekari-pay__facts">
          <div class="mekari-pay__row">
            <dt><MpText size="label" color="text.secondary">Jenis pajak</MpText></dt>
            <dd><MpText size="label">{{ billing.taxType }}</MpText></dd>
          </div>
          <div class="mekari-pay__row">
            <dt><MpText size="label" color="text.secondary">Masa pajak</MpText></dt>
            <dd><MpText size="label">{{ billing.masa }}</MpText></dd>
          </div>
          <div class="mekari-pay__row">
            <dt><MpText size="label" color="text.secondary">Tanggal expired</MpText></dt>
            <dd><MpText size="label">{{ formatDateTime(billing.expiresAt) }}</MpText></dd>
          </div>
          <div class="mekari-pay__row">
            <dt><MpText size="label" weight="semiBold">Jumlah yang dibayar</MpText></dt>
            <dd><MpText id="mekari-pay-amount" size="label" weight="semiBold">{{ formatRp(billing.amount) }}</MpText></dd>
          </div>
        </dl>
        <div class="mekari-pay__actions">
          <MpButton id="mekari-pay-cancel" variant="ghost" :is-disabled="isPaying" @click="cancel">Kembali ke SPT</MpButton>
          <MpButton id="mekari-pay-submit" :is-loading="isPaying" :is-disabled="isPaying" @click="payNow">Bayar Pajak</MpButton>
        </div>
      </template>

      <template v-else>
        <MpText id="mekari-pay-empty" size="label" color="text.secondary">
          Tidak ada ID Billing yang menunggu pembayaran untuk SPT ini.
        </MpText>
        <div class="mekari-pay__actions">
          <MpButton id="mekari-pay-back" variant="secondary" @click="navigateTo(returnTo)">Kembali ke SPT</MpButton>
        </div>
      </template>
    </div>
  </main>
</template>

<style scoped>
.mekari-pay {
  display: flex;
  justify-content: center;
  min-height: 100dvh;
  padding: var(--mp-spacing-10) var(--mp-spacing-4);
  background: var(--mp-colors-background-surface);
}

.mekari-pay__card {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-4);
  width: 100%;
  max-width: 480px;
  height: fit-content;
  padding: var(--mp-spacing-6);
  border: 1px solid var(--mp-colors-border-default);
  border-radius: var(--mp-radii-md);
  background: var(--mp-colors-background-stage);
}

.mekari-pay__facts {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-2);
  margin: 0;
}

.mekari-pay__row {
  display: flex;
  justify-content: space-between;
  gap: var(--mp-spacing-4);
}
.mekari-pay__row dd {
  margin: 0;
  text-align: right;
}

.mekari-pay__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--mp-spacing-2);
}
</style>
