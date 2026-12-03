<script setup lang="ts">
import {
  MpButton,
  MpIcon,
  MpModal,
  MpModalBody,
  MpModalCloseButton,
  MpModalContent,
  MpModalFooter,
  MpModalHeader,
  MpModalOverlay,
  MpRadio,
  MpText,
} from '@mekari/pixel3'
import {
  CUMULATIVE_MIN_MONTHS,
  type ModuleId,
  PURCHASE_URL,
  QUOTA_RESET_DAY,
  SUPPORT_URL,
  TOPUP_LAST_DAY,
  moduleLabel,
  remaining,
  topupValidUntil,
} from '~/data/subscription'
import { formatCount } from '~/utils/currency'
import { formatDmyLong } from '~/utils/date'

/**
 * The one modal behind every "kuota habis" dead end, in four variants.
 * Source layout: jurnal-tax organisms/error/UploadLimit ("Kuota upload tidak mencukupi").
 *
 * The variant is not chosen here — `useSubscription().route` derives it from the package
 * and the renewal distance (BR-021 / BR-022 / BR-023). The only branch that matters to a
 * reader: a Standard customer within 21 days of renewal is handed to an Account Manager
 * and is deliberately NOT offered a self-serve top-up, because that quota would expire at
 * the next reset anyway. Cumulative keeps self-serve top-up at any point in its term.
 * In the Self-serve subscription version that same customer gets `renew` instead:
 * self-serve renewal first, top-up second, and renewal only once the subscription lapsed.
 */
const props = defineProps<{ isOpen: boolean, moduleId: ModuleId | null }>()
const emit = defineEmits<{ close: [] }>()

const { subscription, renewalDays, hasExpired, selfServeRenewal, route } = useSubscription()

const label = computed(() => (props.moduleId ? moduleLabel(props.moduleId) : 'upload'))
const quota = computed(() => (props.moduleId ? subscription.value.quota[props.moduleId] : null))

/**
 * Self-serve renewal offers two ways on, as option cards with one primary action (benchmarked
 * on Jurnal FUP "Pilih masa berlaku kuota"), rather than prose plus three footer buttons.
 * Renewal is preselected; a lapsed subscription has no top-up option at all.
 */
type RenewChoice = 'renew' | 'topup'
const choice = ref<RenewChoice>('renew')
watch(() => props.isOpen, (open) => { if (open) choice.value = 'renew' })

const endLabel = computed(() => formatDmyLong(subscription.value.endDate))
/** Self-serve subscription version: renewal and top-up are bought in-app, not on klikpajak.id. */
const CHECKOUT_PATH = '/v2/main/setting/quota-management/checkout'
const checkoutModule = computed(() => props.moduleId ?? 'efaktur')

function goCheckout(item: 'renew' | 'topup') {
  emit('close')
  navigateTo({ path: CHECKOUT_PATH, query: item === 'renew' ? { item } : { item, module: checkoutModule.value } })
}

const wantsRenewal = computed(() => choice.value === 'renew' || hasExpired.value)
const renewCta = computed(() =>
  wantsRenewal.value ? 'Perpanjang langganan' : `Tambah kuota ${label.value}`,
)

const title = computed(() =>
  route.value === 'upgrade' ? `Kuota ${label.value} habis` : 'Kuota upload tidak mencukupi',
)
</script>

<template>
  <MpModal
    id="quota-blocked-modal"
    :is-open="isOpen"
    size="md"
    @close="emit('close')"
  >
    <MpModalContent>
      <MpModalHeader>
        {{ title }}
        <MpModalCloseButton />
      </MpModalHeader>

      <MpModalBody>
        <div class="quota-blocked">
          <!-- Shared facts: what package, and what is left. -->
          <dl class="quota-blocked__facts">
            <div class="quota-blocked__row">
              <dt><MpText size="label" color="text.secondary">Paket kuota aktif</MpText></dt>
              <dd><MpText size="label">{{ subscription.packageName }}</MpText></dd>
            </div>
            <div v-if="quota" class="quota-blocked__row">
              <dt><MpText size="label" color="text.secondary">Sisa kuota {{ label }}</MpText></dt>
              <dd><MpText size="label" weight="semiBold">{{ formatCount(remaining(quota)) }}</MpText></dd>
            </div>
          </dl>

          <!-- Freemium / legacy → the two paid packages (AC-009).
               BR-017: Cumulative is never the default, so neither card is preselected or
               marked recommended, and Standard is listed first. -->
          <template v-if="route === 'upgrade'">
            <MpText size="label" color="text.secondary">
              Pilih paket berbayar untuk melanjutkan. Harga paket berlaku untuk ketiga modul sekaligus.
            </MpText>
            <div class="quota-blocked__packages">
              <div class="quota-blocked__package">
                <MpText size="label" weight="semiBold">Klikpajak Quota</MpText>
                <MpText size="label-small" color="text.secondary">
                  Kuota direset setiap tanggal {{ QUOTA_RESET_DAY }} tiap bulan.
                </MpText>
              </div>
              <div class="quota-blocked__package">
                <MpText size="label" weight="semiBold">Klikpajak Quota - Cumulative</MpText>
                <MpText size="label-small" color="text.secondary">
                  Kuota tidak direset selama masa langganan. Tersedia untuk masa langganan minimal
                  {{ CUMULATIVE_MIN_MONTHS }} bulan.
                </MpText>
              </div>
            </div>
          </template>

          <!-- Standard, subscription still active → self-serve top-up (BR-021 / AC-004). -->
          <template v-else-if="route === 'topup'">
            <MpText size="label">Silakan tambah kuota untuk melanjutkan upload ke DJP.</MpText>
            <MpText size="label-small" color="text.secondary">
              Kuota tambahan hanya berlaku sampai tanggal {{ TOPUP_LAST_DAY }}, sebelum kuota direset
              pada tanggal {{ QUOTA_RESET_DAY }}.
            </MpText>
          </template>

          <!-- Standard, within 21 days of renewal → Account Manager, no top-up (BR-022 / AC-005). -->
          <template v-else-if="route === 'contact-am'">
            <MpText size="label">
              <template v-if="hasExpired">
                Langganan Anda sudah berakhir pada {{ formatDmyLong(subscription.endDate) }}.
              </template>
              <template v-else>
                Langganan Anda berakhir dalam {{ renewalDays }} hari, pada
                {{ formatDmyLong(subscription.endDate) }}.
              </template>
            </MpText>
            <MpText size="label-small" color="text.secondary">
              Hubungi Account Manager Anda untuk memperpanjang langganan beserta kuotanya.
            </MpText>
          </template>

          <!-- Self-serve subscription version: same customer as contact-am, renewal first. -->
          <template v-else-if="route === 'renew'">
            <MpText size="label">
              <template v-if="hasExpired">Langganan Anda sudah berakhir pada {{ endLabel }}.</template>
              <template v-else>Langganan Anda berakhir dalam {{ renewalDays }} hari, pada {{ endLabel }}.</template>
              Pilih cara untuk melanjutkan upload ke DJP.
            </MpText>

            <div class="quota-blocked__options" role="radiogroup" aria-label="Cara melanjutkan upload">
              <div
                class="quota-blocked__option"
                :class="{ 'quota-blocked__option--selected': choice === 'renew' || hasExpired }"
                @click="choice = 'renew'"
              >
                <span class="quota-blocked__option-icon"><MpIcon name="refresh" size="md" color="icon.brand" /></span>
                <div class="quota-blocked__option-body">
                  <MpText size="label" weight="semiBold">Perpanjang langganan</MpText>
                  <ul class="quota-blocked__bullets">
                    <li><MpText size="label-small" color="text.secondary">Kuota semua modul kembali penuh, direset setiap tanggal {{ QUOTA_RESET_DAY }}.</MpText></li>
                    <li><MpText size="label-small" color="text.secondary">Langganan berlanjut setelah {{ endLabel }}.</MpText></li>
                  </ul>
                </div>
                <MpRadio
                  v-if="!hasExpired"
                  id="quota-blocked-choice-renew"
                  name="quota-blocked-choice"
                  value="renew"
                  :model-value="choice"
                  aria-label="Perpanjang langganan"
                  @update:model-value="choice = 'renew'"
                />
              </div>

              <div
                v-if="!hasExpired"
                class="quota-blocked__option"
                :class="{ 'quota-blocked__option--selected': choice === 'topup' }"
                @click="choice = 'topup'"
              >
                <span class="quota-blocked__option-icon"><MpIcon name="add-circular" size="md" color="icon.brand" /></span>
                <div class="quota-blocked__option-body">
                  <MpText size="label" weight="semiBold">Tambah kuota {{ label }}</MpText>
                  <ul class="quota-blocked__bullets">
                    <li><MpText size="label-small" color="text.secondary">Hanya menambah kuota {{ label }}.</MpText></li>
                    <li><MpText size="label-small" color="text.secondary">Berlaku sampai {{ formatDmyLong(topupValidUntil()) }}, sebelum kuota direset.</MpText></li>
                  </ul>
                </div>
                <MpRadio
                  id="quota-blocked-choice-topup"
                  name="quota-blocked-choice"
                  value="topup"
                  :model-value="choice"
                  :aria-label="`Tambah kuota ${label}`"
                  @update:model-value="choice = 'topup'"
                />
              </div>
            </div>
          </template>

          <!-- Cumulative → top-up stays available, tied to the main end date (BR-023 / AC-006). -->
          <template v-else>
            <MpText size="label">Silakan tambah kuota untuk melanjutkan upload ke DJP.</MpText>
            <MpText size="label-small" color="text.secondary">
              Kuota tambahan berlaku sampai {{ formatDmyLong(subscription.endDate) }}, mengikuti masa
              langganan utama.
            </MpText>
          </template>
        </div>
      </MpModalBody>

      <MpModalFooter>
        <div class="quota-blocked__actions">
          <MpButton id="quota-blocked-cancel" variant="ghost" @click="emit('close')">Nanti saja</MpButton>
          <MpButton
            v-if="route === 'contact-am'"
            id="quota-blocked-contact"
            as="a"
            :href="SUPPORT_URL"
            target="_blank"
            rel="noopener"
          >
            Hubungi Account Manager
          </MpButton>
          <MpButton
            v-else-if="route === 'renew'"
            id="quota-blocked-renew"
            @click="goCheckout(wantsRenewal ? 'renew' : 'topup')"
          >
            {{ renewCta }}
          </MpButton>
          <MpButton
            v-else-if="selfServeRenewal && route !== 'upgrade'"
            id="quota-blocked-checkout"
            @click="goCheckout('topup')"
          >
            Tambah kuota
          </MpButton>
          <MpButton
            v-else
            id="quota-blocked-purchase"
            as="a"
            :href="PURCHASE_URL"
            target="_blank"
            rel="noopener"
          >
            {{ route === 'upgrade' ? 'Lihat paket' : 'Tambah kuota' }}
          </MpButton>
        </div>
      </MpModalFooter>
    </MpModalContent>
    <MpModalOverlay />
  </MpModal>
</template>

<style scoped>
.quota-blocked {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-3);
}

.quota-blocked__facts {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-1);
  margin: 0;
  padding: var(--mp-spacing-3);
  border-radius: var(--mp-radii-md);
  background: var(--mp-colors-background-neutral);
}

.quota-blocked__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--mp-spacing-4);
}

/* Without this the label wraps mid-phrase ("Paket kuota" / "aktif") in a narrow modal. */
.quota-blocked__row dt {
  flex: 0 0 auto;
  white-space: nowrap;
}

.quota-blocked__row dd {
  margin: 0;
  text-align: right;
}

.quota-blocked__packages {
  display: flex;
  flex-wrap: wrap;
  gap: var(--mp-spacing-3);
}

.quota-blocked__package {
  display: flex;
  flex: 1 1 200px;
  flex-direction: column;
  gap: var(--mp-spacing-1);
  padding: var(--mp-spacing-3);
  border: 1px solid var(--mp-colors-border-default);
  border-radius: var(--mp-radii-md);
}

.quota-blocked__options {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-3);
}

.quota-blocked__option {
  display: flex;
  align-items: flex-start;
  gap: var(--mp-spacing-3);
  padding: var(--mp-spacing-4);
  border: 1px solid var(--mp-colors-border-default);
  border-radius: var(--mp-radii-md);
  cursor: pointer;
}

.quota-blocked__option--selected {
  border-color: var(--mp-colors-border-selected);
  background: var(--mp-colors-background-brand);
}

.quota-blocked__option-icon {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: var(--mp-sizes-10);
  height: var(--mp-sizes-10);
  border-radius: var(--mp-radii-md);
  background: var(--mp-colors-background-brand-selected);
}

.quota-blocked__option-body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: var(--mp-spacing-1);
}

.quota-blocked__bullets {
  margin: 0;
  padding-left: var(--mp-spacing-4);
  list-style: disc;
  color: var(--mp-colors-text-secondary);
}

.quota-blocked__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--mp-spacing-2);
  width: 100%;
}
</style>
