<script setup lang="ts">
import {
  MpButton,
  MpCheckbox,
  MpIcon,
  MpInput,
  MpInputGroup,
  MpInputLeftAddon,
  MpInputRightAddon,
  MpPopover,
  MpPopoverContent,
  MpPopoverList,
  MpPopoverListItem,
  MpPopoverTrigger,
  MpTable,
  MpTableBody,
  MpTableCell,
  MpTableContainer,
  MpTableHead,
  MpTableRow,
  MpText,
  toast,
} from '@mekari/pixel3'
import {
  type CheckoutLine,
  MODULES,
  type ModuleId,
  RENEWAL_MONTHS,
  SELF_SERVE_RENEWAL_SINCE,
  TOPUP_PACK,
  canRenew,
  canTopup,
  isCumulative,
  lineAmount,
  lineUnitPrice,
  moduleLabel,
  ppnOf,
  renewalPeriod,
  topupValidity,
} from '~/data/subscription'
import { formatCount, formatRp } from '~/utils/currency'
import { formatDmyLong } from '~/utils/date'
import blankSlateImage from '~/assets/images/blankslate-spt.png'

// Pengaturan › Manajemen kuota › Pembayaran — Self-serve subscription version only.
// Benchmarked on Jurnal FUP checkout (Figma FxYQGu4HPw2EN52PhyeYUS › 5441:306808): cart on
// the left, payment breakdown on the right, Bayar gated on Syarat & Ketentuan.
// Entry: ?item=renew, or ?item=topup&module=<ModuleId>. Payment is mocked.
useHead({ title: 'Pembayaran · Klikpajak' })

const PENGATURAN_PATH = '/main/setting/account/tax'
const QUOTA_PATH = '/v2/main/setting/quota-management'

const { has } = usePrototypeVersion()
const route = useRoute()
const { subscription, checkout } = useSubscription()

const isModule = (v: unknown): v is ModuleId => MODULES.some(m => m.id === v)

/** The cart, seeded from the link. Anything the package does not allow is dropped. */
function initialLines(): CheckoutLine[] {
  const sub = subscription.value
  if (route.query.item === 'renew') return canRenew(sub) ? [{ kind: 'renew' }] : []
  if (!canTopup(sub)) return []
  const moduleId = isModule(route.query.module) ? route.query.module : 'efaktur'
  return [{ kind: 'topup', moduleId, packs: 1 }]
}
const lines = ref<CheckoutLine[]>(initialLines())

const isRenewal = computed(() => lines.value.some(l => l.kind === 'renew'))
const cartTitle = computed(() => (isRenewal.value ? 'Perpanjang langganan' : 'Kuota tambahan'))

const topupLines = computed(() => lines.value.filter((l): l is Extract<CheckoutLine, { kind: 'topup' }> => l.kind === 'topup'))
/** Modules not yet in the cart — what "Tambah kuota" can still add. */
const addable = computed(() => MODULES.filter(m => !topupLines.value.some(l => l.moduleId === m.id)))

function addModule(moduleId: ModuleId, close: () => void) {
  lines.value.push({ kind: 'topup', moduleId, packs: 1 })
  close()
}

const MAX_PACKS = 99

function setPacks(line: Extract<CheckoutLine, { kind: 'topup' }>, packs: number) {
  line.packs = Math.max(1, Math.min(MAX_PACKS, packs))
}

/** Typed quantity: digits only; an empty field keeps the last value until a number is typed. */
function onQty(line: Extract<CheckoutLine, { kind: 'topup' }>, value: unknown) {
  const parsed = Number.parseInt(String(value ?? '').replace(/\D/g, ''), 10)
  if (Number.isFinite(parsed)) setPacks(line, parsed)
}

function removeLine(index: number) {
  lines.value.splice(index, 1)
}

const subtotal = computed(() => lines.value.reduce((sum, l) => sum + lineAmount(subscription.value, l), 0))
const ppn = computed(() => ppnOf(subtotal.value))
const total = computed(() => subtotal.value + ppn.value)

const agreed = ref(false)
const canPay = computed(() => agreed.value && lines.value.length > 0 && total.value > 0)

function lineName(line: CheckoutLine): string {
  return line.kind === 'renew' ? subscription.value.packageName : `Kuota ${moduleLabel(line.moduleId)}`
}

function lineCaption(line: CheckoutLine): string {
  if (line.kind === 'renew') return `${RENEWAL_MONTHS} bulan, kuota semua modul seperti paket saat ini`
  return `${formatCount(TOPUP_PACK[line.moduleId].size)} kuota per paket`
}

function linePeriod(line: CheckoutLine): string {
  if (line.kind === 'renew') {
    const p = renewalPeriod(subscription.value)
    return `${formatDmyLong(p.start)} – ${formatDmyLong(p.end)}`
  }
  return `s.d. ${formatDmyLong(topupValidity(subscription.value))}`
}

const periodHint = computed(() => {
  if (isRenewal.value) return 'Masa langganan baru dimulai sehari setelah langganan saat ini berakhir.'
  return isCumulative(subscription.value)
    ? 'Kuota tambahan berlaku sampai akhir masa langganan utama.'
    : 'Kuota tambahan berlaku sampai sehari sebelum kuota direset, dan tidak melewati akhir langganan.'
})

function pay() {
  if (!canPay.value) return
  const summary = isRenewal.value
    ? `Langganan diperpanjang sampai ${formatDmyLong(renewalPeriod(subscription.value).end)}.`
    : topupLines.value
        .map(l => `${moduleLabel(l.moduleId)} +${formatCount(TOPUP_PACK[l.moduleId].size * l.packs)}`)
        .join(', ')
  checkout(lines.value)
  toast.notify({
    id: 'toast-quota-checkout',
    variant: 'success',
    title: isRenewal.value ? 'Pembayaran berhasil' : `Pembayaran berhasil. Kuota bertambah: ${summary}`,
    ...(isRenewal.value ? { description: summary } : {}),
  })
  navigateTo(QUOTA_PATH)
}
</script>

<template>
  <!-- Outside the Self-serve subscription version this route does not exist yet. -->
  <KpNotPorted v-if="!has(SELF_SERVE_RENEWAL_SINCE)" />

  <div v-else class="checkout-page">
    <KpPageHeader
      title="Pembayaran"
      :breadcrumbs="[{ label: 'Pengaturan', to: PENGATURAN_PATH }, { label: 'Manajemen kuota', to: QUOTA_PATH }]"
    />

    <KpStage>
      <div class="checkout">
        <KpBlankSlate
          v-if="!lines.length"
          class="checkout__empty"
          :image="blankSlateImage"
          title="Belum ada item untuk dibayar"
          description="Pilih perpanjangan langganan atau tambah kuota dari halaman Manajemen kuota."
        >
          <MpButton id="checkout-empty-back" variant="secondary" @click="navigateTo(QUOTA_PATH)">Kembali ke Manajemen kuota</MpButton>
        </KpBlankSlate>

        <template v-else>
          <!-- Cart -->
          <section class="checkout__card checkout__cart" aria-labelledby="checkout-cart-title">
            <MpText id="checkout-cart-title" as="h2" size="h3" weight="semiBold">{{ cartTitle }}</MpText>

            <MpTableContainer>
              <MpTable>
                <MpTableHead>
                  <MpTableRow>
                    <MpTableCell scope="col">Nama</MpTableCell>
                    <MpTableCell scope="col" class="checkout__num">Harga satuan</MpTableCell>
                    <MpTableCell scope="col" class="checkout__center">Jumlah</MpTableCell>
                    <MpTableCell scope="col">
                      <span class="checkout__period-head">
                        Periode
                        <span v-tooltip="{ label: periodHint, placement: 'top' }" class="checkout__info" tabindex="0" :aria-label="periodHint">
                          <MpIcon name="info" size="sm" color="icon.default" />
                        </span>
                      </span>
                    </MpTableCell>
                    <MpTableCell scope="col" class="checkout__num">Total harga</MpTableCell>
                    <MpTableCell scope="col"><span class="kp-sr-only">Hapus</span></MpTableCell>
                  </MpTableRow>
                </MpTableHead>
                <MpTableBody>
                  <MpTableRow v-for="(line, i) in lines" :key="line.kind === 'renew' ? 'renew' : line.moduleId">
                    <MpTableCell as="td" scope="row">
                      <div class="checkout__name">
                        <MpText size="label" weight="semiBold">{{ lineName(line) }}</MpText>
                        <MpText size="label-small" color="text.secondary">{{ lineCaption(line) }}</MpText>
                      </div>
                    </MpTableCell>
                    <MpTableCell as="td" class="checkout__num">{{ formatRp(lineUnitPrice(subscription, line)) }}</MpTableCell>
                    <MpTableCell as="td" class="checkout__center">
                      <!-- Editable quantity with −/+ (FUP "Jumlah"); clamped to 1–99 on input. -->
                      <MpInputGroup v-if="line.kind === 'topup'" :id="`checkout-qty-${line.moduleId}-group`" size="sm" class="checkout__stepper">
                        <MpInputLeftAddon :id="`checkout-qty-${line.moduleId}-minus-addon`">
                          <button
                            :id="`checkout-minus-${line.moduleId}`"
                            type="button"
                            class="kp-icon-btn"
                            :disabled="line.packs <= 1"
                            :aria-label="`Kurangi paket ${moduleLabel(line.moduleId)}`"
                            @click="setPacks(line, line.packs - 1)"
                          >
                            <MpIcon name="minus-circular" size="md" />
                          </button>
                        </MpInputLeftAddon>
                        <MpInput
                          :id="`checkout-qty-${line.moduleId}`"
                          :model-value="String(line.packs)"
                          size="sm"
                          class="checkout__qty"
                          inputmode="numeric"
                          autocomplete="off"
                          :aria-label="`Jumlah paket ${moduleLabel(line.moduleId)}`"
                          @update:model-value="onQty(line, $event)"
                        />
                        <MpInputRightAddon :id="`checkout-qty-${line.moduleId}-plus-addon`">
                          <button
                            :id="`checkout-plus-${line.moduleId}`"
                            type="button"
                            class="kp-icon-btn"
                            :disabled="line.packs >= MAX_PACKS"
                            :aria-label="`Tambah paket ${moduleLabel(line.moduleId)}`"
                            @click="setPacks(line, line.packs + 1)"
                          >
                            <MpIcon name="add-circular" size="md" />
                          </button>
                        </MpInputRightAddon>
                      </MpInputGroup>
                      <MpText v-else size="label">1</MpText>
                    </MpTableCell>
                    <MpTableCell as="td">{{ linePeriod(line) }}</MpTableCell>
                    <MpTableCell as="td" class="checkout__num">
                      <MpText size="label" weight="semiBold">{{ formatRp(lineAmount(subscription, line)) }}</MpText>
                    </MpTableCell>
                    <MpTableCell as="td">
                      <button
                        v-if="lines.length > 1"
                        :id="`checkout-remove-${i}`"
                        type="button"
                        class="kp-icon-btn"
                        :aria-label="`Hapus ${lineName(line)}`"
                        @click="removeLine(i)"
                      >
                        <MpIcon name="minus" size="md" />
                      </button>
                    </MpTableCell>
                  </MpTableRow>
                </MpTableBody>
              </MpTable>
            </MpTableContainer>

            <div class="checkout__cart-foot">
              <!-- Renewal carts stay single-line: see the cart rule in data/subscription.ts. -->
              <MpPopover
                v-if="!isRenewal && addable.length"
                id="checkout-add-module"
                placement="bottom-start"
                trigger="click"
                use-portal
                is-close-on-escape
                :is-keep-alive="false"
                v-slot="{ onClosePopover }"
              >
                <MpPopoverTrigger>
                  <MpButton id="checkout-add-module-trigger" variant="secondary" left-icon="add-circular">Tambah kuota</MpButton>
                </MpPopoverTrigger>
                <MpPopoverContent class="checkout-add-menu">
                  <MpPopoverList>
                    <MpPopoverListItem
                      v-for="m in addable"
                      :id="`checkout-add-${m.id}`"
                      :key="m.id"
                      @click="addModule(m.id, onClosePopover)"
                    >
                      Kuota {{ m.label }}
                    </MpPopoverListItem>
                  </MpPopoverList>
                </MpPopoverContent>
              </MpPopover>
              <span v-else />

              <div class="checkout__subtotal">
                <MpText size="label" weight="semiBold">Subtotal</MpText>
                <MpText size="label" weight="semiBold">{{ formatRp(subtotal) }}</MpText>
              </div>
            </div>
          </section>

          <!-- Payment breakdown -->
          <aside class="checkout__card checkout__summary" aria-labelledby="checkout-summary-title">
            <MpText id="checkout-summary-title" as="h2" size="h3" weight="semiBold">Rincian pembayaran</MpText>

            <dl class="checkout__rows">
              <div class="checkout__row">
                <dt><MpText size="label" color="text.secondary">Subtotal</MpText></dt>
                <dd><MpText size="label">{{ formatRp(subtotal) }}</MpText></dd>
              </div>
              <div class="checkout__row">
                <dt>
                  <span class="checkout__period-head">
                    <MpText size="label" color="text.secondary">PPN</MpText>
                    <span v-tooltip="{ label: 'PPN 12% × DPP nilai lain 11/12 (PMK 131/2024)', placement: 'top' }" class="checkout__info" tabindex="0" aria-label="PPN 12% dikali DPP nilai lain 11/12">
                      <MpIcon name="info" size="sm" color="icon.default" />
                    </span>
                  </span>
                </dt>
                <dd><MpText size="label">{{ formatRp(ppn) }}</MpText></dd>
              </div>
            </dl>

            <div class="checkout__row checkout__total">
              <MpText size="label" weight="semiBold">Total pembayaran</MpText>
              <MpText size="label" weight="semiBold">{{ formatRp(total) }}</MpText>
            </div>

            <MpCheckbox id="checkout-agree" :is-checked="agreed" @change="(v: boolean) => (agreed = v)">
              Saya telah membaca dan menyetujui
              <a class="checkout__link" href="https://www.klikpajak.id/syarat-dan-ketentuan" target="_blank" rel="noopener" @click.stop>Syarat &amp; Ketentuan</a>
              yang berlaku.
            </MpCheckbox>

            <div class="checkout__actions">
              <MpButton id="checkout-back" variant="ghost" @click="navigateTo(QUOTA_PATH)">Kembali</MpButton>
              <MpButton id="checkout-pay" :is-disabled="!canPay" @click="pay">Bayar</MpButton>
            </div>
          </aside>
        </template>
      </div>
    </KpStage>
  </div>
</template>

<style scoped>
.checkout-page {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

/* Stacks on the content width, not the window: with the sidebar open a 1200px window
   leaves the cart too narrow for its six columns. */
.checkout-page :deep(.kp-stage) {
  container-type: inline-size;
}

.checkout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(280px, 360px);
  align-items: start;
  gap: var(--mp-spacing-6);
  padding: var(--mp-spacing-6);
}

.checkout__empty {
  grid-column: 1 / -1;
}

.checkout__card {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-4);
  padding: var(--mp-spacing-6);
  border: 1px solid var(--mp-colors-border-default);
  border-radius: var(--mp-radii-md);
  background: var(--mp-colors-background-stage);
}

.checkout__summary {
  position: sticky;
  top: var(--mp-spacing-6);
}

.checkout__name {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-3xs);
}

.checkout__num {
  text-align: right;
  white-space: nowrap;
}

.checkout__center {
  text-align: center;
}

.checkout__period-head {
  display: inline-flex;
  align-items: center;
  gap: var(--mp-spacing-1);
}

.checkout__info {
  display: inline-flex;
  cursor: help;
}

.checkout__stepper {
  width: var(--mp-spacing-32);
  margin: 0 auto;
}

/* The number sits centred between the two buttons, like FUP's stepper. */
.checkout__qty :deep(input),
.checkout__qty {
  text-align: center;
}

.checkout__cart-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mp-spacing-4);
  padding-top: var(--mp-spacing-2);
  border-top: 1px solid var(--mp-colors-border-default);
}

.checkout__subtotal {
  display: flex;
  gap: var(--mp-spacing-8);
}

.checkout__rows {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-3);
  margin: 0;
}

.checkout__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mp-spacing-4);
}

.checkout__row dd {
  margin: 0;
}

.checkout__total {
  padding-top: var(--mp-spacing-4);
  border-top: 1px solid var(--mp-colors-border-default);
}

.checkout__link {
  color: var(--mp-colors-text-link);
}

.checkout__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--mp-spacing-2);
}

@container (max-width: 1080px) {
  .checkout {
    grid-template-columns: minmax(0, 1fr);
  }

  .checkout__summary {
    position: static;
  }
}
</style>

<style>
/* Unscoped: MpPopoverContent is teleported. */
.checkout-add-menu {
  min-width: var(--mp-sizes-56);
}
</style>
