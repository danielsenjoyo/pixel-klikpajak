<script setup lang="ts">
import {
  MpBadge,
  MpBanner,
  MpBannerDescription,
  MpBannerIcon,
  MpBannerTitle,
  MpButton,
  MpModal,
  MpModalBody,
  MpModalCloseButton,
  MpModalContent,
  MpModalFooter,
  MpModalHeader,
  MpModalOverlay,
  MpText,
  toast,
} from '@mekari/pixel3'
import {
  type EntityRow,
  ERROR_COPY,
  PJAP_NAME,
  ROLE_LABEL,
  SINCE_VERSION,
  STATUS_BADGE,
  STATUS_LABEL,
  needsKey,
} from '~/data/djpApiKey'

// Pengaturan › Perusahaan › API Key DJP (PRD P0-4).
// PRD: Confluence PD/51418988545 "PRD – Connect Coretax API Key PJAP to Klikpajak".
// The settings entry point is the "set it up in advance" path; the main one is the
// just-in-time prompt on a feature that needs the key.
useHead({ title: 'API Key DJP · Klikpajak' })

const PENGATURAN_PATH = '/main/setting/account/tax'

const { has } = usePrototypeVersion()
const {
  company,
  companyId,
  connection,
  status,
  canManage,
  role,
  entities,
  summary,
  isGroupAdmin,
  nextEntity,
  goToNextEntity,
  removeKey,
} = useDjpApiKey()
const { switchCompany } = useSession()

// ── Connect panel ────────────────────────────────────────────────────────────
// Keyed so re-opening after a failed attempt mounts a fresh panel (CLAUDE.md: a
// prop-closed drawer ignores the next open).
const isConnectOpen = ref(false)
const connectKey = ref(0)
function openConnect() {
  connectKey.value += 1
  isConnectOpen.value = true
}

function onConnected() {
  isConnectOpen.value = false
  toast.notify({ id: 'toast-djp-connected', variant: 'success', title: 'API Key PJAP berhasil dihubungkan' })
}

// ── Remove ───────────────────────────────────────────────────────────────────
// Confirmed, because removing the key stops every feature that depends on it and the
// replacement has to be fetched from Coretax again.
const isRemoveOpen = ref(false)
function confirmRemove() {
  removeKey('settings')
  isRemoveOpen.value = false
  toast.notify({ id: 'toast-djp-removed', variant: 'success', title: 'API Key PJAP dihapus dari Klikpajak' })
}

const lastError = computed(() => (connection.value.lastError ? ERROR_COPY[connection.value.lastError] : null))

/** The guided sequence (P1-2) switches company, so the panel opens on the new one. */
function onNextEntity() {
  const next = goToNextEntity(companyId.value)
  if (!next) return
  nextTick(() => openConnect())
}

/**
 * A row leads to its own company — the key is per NPWP, so looking at one means being in
 * it. Only a row that still needs a key opens the panel; "Lihat" on a connected entity
 * just shows its card.
 */
function onOpenEntity(row: EntityRow) {
  switchCompany(row.companyId)
  nextTick(() => { if (canManage.value && needsKey(row.status)) openConnect() })
}

const DjpApiKeyDevPanel = import.meta.dev
  ? defineAsyncComponent(() => import('~/dev/DjpApiKeyDevPanel.vue'))
  : null
</script>

<template>
  <!-- Until the version that introduces it, this route is simply not part of the product:
       the sidebar has no entry for it, and a shared link lands on the usual placeholder
       rather than a half-page with a status badge for a feature that does not exist. -->
  <KpNotPorted v-if="!has(SINCE_VERSION)" />

  <div v-else class="djp-page">
    <KpPageHeader title="API Key DJP" :breadcrumbs="[{ label: 'Pengaturan', to: PENGATURAN_PATH }]">
      <template #status>
        <MpBadge id="djp-status" for="additionalInformation" :type="STATUS_BADGE[status]">
          {{ STATUS_LABEL[status] }}
        </MpBadge>
      </template>
      <template v-if="canManage" #actions>
        <MpButton v-if="status === 'connected'" id="djp-replace" variant="secondary" @click="openConnect">
          Ganti kunci
        </MpButton>
        <MpButton v-else id="djp-connect-cta" @click="openConnect">Hubungkan API Key PJAP</MpButton>
      </template>
    </KpPageHeader>

    <KpStage>
      <div class="djp-page__body">
        <!-- A key that DJP has started refusing: the one state that needs saying out
             loud, because nothing else on this screen looks different until a filing fails. -->
        <MpBanner v-if="status === 'invalid'" key="invalid" id="djp-banner-invalid" variant="danger">
          <MpBannerIcon id="djp-banner-invalid-icon" />
          <MpBannerTitle id="djp-banner-invalid-title">{{ lastError?.title ?? 'Kunci tidak berlaku lagi' }}</MpBannerTitle>
          <MpBannerDescription id="djp-banner-invalid-desc">
            {{ lastError?.description }} Fitur DJP yang memerlukan kunci ini tidak bisa dipakai sampai kunci baru dihubungkan.
          </MpBannerDescription>
        </MpBanner>

        <section class="djp-card">
          <div class="djp-card__head">
            <div>
              <MpText as="h2" size="h2" weight="semiBold">{{ company.name }}</MpText>
              <MpText size="body-small" color="text.secondary">NPWP {{ company.npwp }}</MpText>
            </div>
            <MpBadge id="djp-card-status" for="tableStatus" :type="STATUS_BADGE[status]">
              {{ STATUS_LABEL[status] }}
            </MpBadge>
          </div>

          <dl class="djp-card__facts">
            <div>
              <dt>API Key PJAP</dt>
              <dd>{{ connection.maskedKey ?? 'Belum ada' }}</dd>
            </div>
            <div>
              <dt>Dihubungkan pada</dt>
              <dd>{{ connection.connectedAt ?? '—' }}</dd>
            </div>
            <div>
              <dt>Terakhir diperiksa ke DJP</dt>
              <dd>{{ connection.lastCheckedAt ?? '—' }}</dd>
            </div>
            <div>
              <dt>Terdaftar sebagai</dt>
              <dd>{{ PJAP_NAME }}</dd>
            </div>
          </dl>

          <MpText size="label-small" color="text.secondary">
            Kunci disimpan terenkripsi dan hanya ditampilkan 4 karakter terakhirnya. Klikpajak tidak pernah
            meminta akun Coretax Anda.
          </MpText>

          <!-- P0-4: non-admins see the status and nothing to press. -->
          <div v-if="canManage" class="djp-card__actions">
            <MpButton v-if="status !== 'connected'" id="djp-card-connect" @click="openConnect">
              Hubungkan API Key PJAP
            </MpButton>
            <template v-else>
              <MpButton id="djp-card-replace" variant="secondary" @click="openConnect">Ganti kunci</MpButton>
              <MpButton id="djp-card-remove" variant="danger" @click="isRemoveOpen = true">Hapus kunci</MpButton>
            </template>
          </div>
          <MpText v-else size="label-small" color="text.secondary">
            Peran Anda ({{ ROLE_LABEL[role] }}) hanya bisa melihat status. Owner atau Admin perusahaan yang mengelola kunci.
          </MpText>
        </section>

        <!-- Group view (P1-1) — only for group admins. -->
        <template v-if="isGroupAdmin">
          <div class="djp-summary">
            <div class="djp-summary__item">
              <MpText size="h2" weight="semiBold">{{ summary.connected }}</MpText>
              <MpText size="label-small" color="text.secondary">Terhubung</MpText>
            </div>
            <div class="djp-summary__item">
              <MpText size="h2" weight="semiBold">{{ summary.notConnected }}</MpText>
              <MpText size="label-small" color="text.secondary">Belum terhubung</MpText>
            </div>
            <div class="djp-summary__item">
              <MpText size="h2" weight="semiBold">{{ summary.invalid }}</MpText>
              <MpText size="label-small" color="text.secondary">Tidak valid</MpText>
            </div>
            <div class="djp-summary__item">
              <MpText size="h2" weight="semiBold">{{ summary.total }}</MpText>
              <MpText size="label-small" color="text.secondary">Total entitas</MpText>
            </div>
          </div>

          <DjpEntityTable
            :rows="entities"
            :active-id="companyId"
            :can-manage="canManage"
            :next="canManage ? nextEntity : null"
            @open="onOpenEntity"
            @next="onNextEntity"
          />
        </template>
      </div>
    </KpStage>

    <DjpConnectPanel
      v-if="isConnectOpen"
      :key="connectKey"
      entry="settings"
      :company-name="company.name"
      @close="isConnectOpen = false"
      @connected="onConnected"
    />

    <MpModal v-if="isRemoveOpen" id="djp-remove" :is-open="isRemoveOpen" size="sm" @close="isRemoveOpen = false">
      <MpModalOverlay />
      <MpModalContent>
        <MpModalHeader>
          Hapus API Key PJAP?
          <MpModalCloseButton id="djp-remove-close" />
        </MpModalHeader>
        <MpModalBody>
          <MpText>
            Fitur DJP yang memerlukan kunci ini akan berhenti bekerja untuk {{ company.name }}.
            Untuk menghubungkannya lagi, kunci harus diambil ulang di Coretax.
          </MpText>
        </MpModalBody>
        <MpModalFooter>
          <MpButton id="djp-remove-cancel" variant="secondary" @click="isRemoveOpen = false">Batal</MpButton>
          <MpButton id="djp-remove-confirm" variant="danger" @click="confirmRemove">Hapus kunci</MpButton>
        </MpModalFooter>
      </MpModalContent>
    </MpModal>

    <component :is="DjpApiKeyDevPanel" v-if="DjpApiKeyDevPanel" />
  </div>
</template>

<style scoped>
.djp-page {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.djp-page__body {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-6);
  padding: var(--mp-spacing-6);
}

.djp-card {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-4);
  max-width: 880px;
  padding: var(--mp-spacing-5);
  border: 1px solid var(--mp-colors-border-default);
  border-radius: var(--mp-radii-md);
}

.djp-card__head {
  display: flex;
  gap: var(--mp-spacing-4);
  align-items: flex-start;
  justify-content: space-between;
}

.djp-card__facts {
  display: grid;
  gap: var(--mp-spacing-4);
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  margin: 0;
}
.djp-card__facts dt {
  color: var(--mp-colors-text-secondary);
  font-size: var(--mp-font-sizes-sm);
  line-height: var(--mp-line-heights-sm);
}
.djp-card__facts dd {
  margin: 0;
  font-size: var(--mp-font-sizes-md);
  font-weight: var(--mp-font-weights-semi-bold);
  line-height: var(--mp-line-heights-md);
}

.djp-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--mp-spacing-2);
}

.djp-summary {
  display: grid;
  gap: var(--mp-spacing-4);
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  max-width: 880px;
}

.djp-summary__item {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-1);
  padding: var(--mp-spacing-4);
  border: 1px solid var(--mp-colors-border-default);
  border-radius: var(--mp-radii-md);
}
</style>
