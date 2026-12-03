<script setup lang="ts">
import { MpButton, MpIcon, MpSelect, MpText } from '@mekari/pixel3'
import {
  type ConnectionStatus,
  DJP_RESPONSES,
  type DjpResponse,
  type KeyRole,
  ROLE_LABEL,
  STATUS_LABEL,
} from '~/data/djpApiKey'

/**
 * Scenario controls for the API Key PJAP flow.
 *
 * Two of the states that matter most cannot be reached by clicking: how DJP answers a
 * check (reject / other NPWP / outage), and who the viewer is — the PRD's non-admin path
 * exists precisely because that user cannot connect the key. Both are inputs here rather
 * than guesses made from the pasted value, which is also how the real system works.
 *
 * Dev-only: the page mounts it behind `import.meta.dev`, so Vite drops it from a
 * production build. It writes through the same setters as the product code.
 */
const { role, djp, status, isGroupAdmin, events, setRole, setDjp, setStatus, setGroupAdmin, resetScenario } = useDjpApiKey()

const isOpen = ref(false)
const root = ref<HTMLElement | null>(null)

const ROLES: KeyRole[] = ['owner', 'admin', 'staff']
const STATUSES: ConnectionStatus[] = ['not_connected', 'connected', 'invalid']

const lastEvents = computed(() => [...events.value].slice(-4).reverse())

function onDocumentClick(e: MouseEvent) {
  if (!isOpen.value) return
  if (root.value && !root.value.contains(e.target as Node)) isOpen.value = false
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
  <div ref="root" class="djp-dev">
    <section v-show="isOpen" id="djp-dev-panel" class="djp-dev__panel" aria-label="Kontrol skenario API Key (dev)">
      <header class="djp-dev__head">
        <MpText size="label-small" weight="semiBold">API Key PJAP (dev only)</MpText>
        <MpButton id="djp-dev-reset" variant="textLink" size="sm" @click="resetScenario()">Reset</MpButton>
      </header>

      <div class="djp-dev__field">
        <MpText size="label-small" color="text.secondary">Jawaban DJP saat diperiksa</MpText>
        <MpSelect
          id="djp-dev-response"
          :model-value="djp"
          size="sm"
          is-full-width
          aria-label="Jawaban DJP saat kunci diperiksa"
          @update:model-value="setDjp($event as DjpResponse)"
        >
          <option v-for="r in DJP_RESPONSES" :key="r.value" :value="r.value">{{ r.label }}</option>
        </MpSelect>
      </div>

      <div class="djp-dev__field">
        <MpText size="label-small" color="text.secondary">Peran pengguna</MpText>
        <MpSelect
          id="djp-dev-role"
          :model-value="role"
          size="sm"
          is-full-width
          aria-label="Peran pengguna"
          @update:model-value="setRole($event as KeyRole)"
        >
          <option v-for="r in ROLES" :key="r" :value="r">{{ ROLE_LABEL[r] }}</option>
        </MpSelect>
      </div>

      <div class="djp-dev__field">
        <MpText size="label-small" color="text.secondary">Status perusahaan aktif</MpText>
        <MpSelect
          id="djp-dev-status"
          :model-value="status"
          size="sm"
          is-full-width
          aria-label="Status koneksi perusahaan aktif"
          @update:model-value="setStatus($event as ConnectionStatus)"
        >
          <option v-for="s in STATUSES" :key="s" :value="s">{{ STATUS_LABEL[s] }}</option>
        </MpSelect>
      </div>

      <div class="djp-dev__field">
        <MpText size="label-small" color="text.secondary">Akses grup</MpText>
        <MpSelect
          id="djp-dev-group"
          :model-value="isGroupAdmin ? 'yes' : 'no'"
          size="sm"
          is-full-width
          aria-label="Akses tampilan grup"
          @update:model-value="setGroupAdmin($event === 'yes')"
        >
          <option value="yes">Group admin</option>
          <option value="no">Satu perusahaan saja</option>
        </MpSelect>
      </div>

      <!-- P0-6: the funnel is the point of the tracking requirement, so show it firing. -->
      <div class="djp-dev__field">
        <MpText size="label-small" color="text.secondary">Event terakhir (Mixpanel)</MpText>
        <ol v-if="lastEvents.length" class="djp-dev__events">
          <li v-for="(e, i) in lastEvents" :key="`${e.at}-${i}`">{{ e.name }}</li>
        </ol>
        <MpText v-else size="label-small" color="text.secondary">Belum ada.</MpText>
      </div>
    </section>

    <button
      class="kp-icon-btn djp-dev__fab"
      type="button"
      :aria-expanded="isOpen"
      aria-controls="djp-dev-panel"
      aria-label="Kontrol skenario API Key (dev only)"
      @click="isOpen = !isOpen"
    >
      <MpIcon :name="isOpen ? 'close' : 'sliders'" size="md" />
    </button>
  </div>
</template>

<style scoped>
.djp-dev {
  position: fixed;
  right: var(--mp-spacing-6);
  bottom: var(--mp-spacing-6);
  z-index: 50;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--mp-spacing-3);
}

.djp-dev__fab {
  width: 48px;
  height: 48px;
  border-radius: var(--mp-radii-full);
  background: var(--mp-colors-background-neutral-bold);
  color: var(--mp-colors-icon-inverse);
  box-shadow: var(--mp-shadows-lg);
}
.djp-dev__fab:hover {
  background: var(--mp-colors-background-neutral-bold-hovered);
}

.djp-dev__panel {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-3);
  width: 300px;
  max-width: calc(100vw - var(--mp-spacing-10));
  max-height: 70vh;
  overflow-y: auto;
  padding: var(--mp-spacing-4);
  border: 1px solid var(--mp-colors-border-default);
  border-radius: var(--mp-radii-md);
  background: var(--mp-colors-background-stage);
  box-shadow: var(--mp-shadows-lg);
}

.djp-dev__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mp-spacing-2);
}

.djp-dev__field {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-1);
  min-width: 0;
}

.djp-dev__events {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-1);
  margin: 0;
  padding-left: var(--mp-spacing-5);
  color: var(--mp-colors-text-secondary);
  font-size: var(--mp-font-sizes-sm);
  line-height: var(--mp-line-heights-sm);
}
</style>
