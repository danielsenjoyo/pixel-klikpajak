<script setup lang="ts">
import {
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
import { CORETAX_STEPS, PJAP_NAME, ROLE_LABEL, revokedNotice } from '~/data/djpApiKey'

/**
 * The just-in-time prompt (PRD P0-3): raised only when a key-dependent feature is opened
 * and the company is Not connected or Invalid. Features that do not need the key never
 * see it, which is the whole of the v1 approach — no campaign, no setup wall at login.
 *
 * Two audiences. An admin gets the connect panel; a non-admin is told who can do it and
 * can notify them (P1-3), because the one thing worse than the setup step is a user who
 * cannot complete it and is not told so.
 *
 * Mounted per open (CLAUDE.md: MpModal ignores `is-open` turning false).
 */
const props = defineProps<{
  /** What the user was trying to do, named in the copy. */
  feature: string
  /** Invalid gets different copy: the key was there and stopped working. */
  isInvalid: boolean
  canManage: boolean
  role: string
}>()
const emit = defineEmits<{ close: [], connect: [] }>()

const isOpen = ref(false)
onMounted(() => { isOpen.value = true })

function close() {
  isOpen.value = false
  emit('close')
}

const title = computed(() => (props.isInvalid
  ? 'API Key PJAP tidak berlaku lagi'
  : 'Hubungkan API Key PJAP dulu'))

const body = computed(() => {
  if (props.isInvalid) return revokedNotice(props.feature)
  return `Untuk memakai ${props.feature}, perusahaan ini perlu mendaftarkan Klikpajak sebagai PJAP di Coretax, lalu menempelkan API Key PJAP-nya di sini. Prosesnya sekali saja per perusahaan.`
})

/** P1-3: the non-admin's way out of the dead end. */
function notifyAdmin() {
  toast.notify({
    id: 'toast-djp-notify-admin',
    variant: 'success',
    title: 'Admin perusahaan sudah diberi tahu lewat notifikasi dan email',
  })
  close()
}
</script>

<template>
  <MpModal id="djp-jit" :is-open="isOpen" size="md" @close="close">
    <MpModalOverlay />
    <MpModalContent>
      <MpModalHeader>
        {{ title }}
        <MpModalCloseButton id="djp-jit-close" />
      </MpModalHeader>

      <MpModalBody>
        <div class="djp-jit">
          <MpText>{{ body }}</MpText>

          <template v-if="canManage">
            <MpText size="body-small" color="text.secondary">Yang akan Anda lakukan:</MpText>
            <ol class="djp-jit__steps">
              <li>Ambil API Key PJAP di Coretax ({{ CORETAX_STEPS.length }} langkah, dipandu di panel berikutnya).</li>
              <li>Tempel kuncinya di Klikpajak — langsung diperiksa ke DJP.</li>
            </ol>
            <MpText size="label-small" color="text.secondary">
              Di Coretax, Klikpajak terdaftar sebagai "{{ PJAP_NAME }}".
            </MpText>
          </template>

          <template v-else>
            <MpText size="body-small" color="text.secondary">
              Peran Anda ({{ ROLE_LABEL[role as keyof typeof ROLE_LABEL] ?? role }}) tidak bisa mengelola API Key PJAP.
              Owner atau Admin perusahaan yang menghubungkannya.
            </MpText>
          </template>
        </div>
      </MpModalBody>

      <MpModalFooter>
        <MpButton id="djp-jit-cancel" variant="secondary" @click="close">Nanti saja</MpButton>
        <MpButton v-if="canManage" id="djp-jit-connect" @click="emit('connect')">Hubungkan sekarang</MpButton>
        <MpButton v-else id="djp-jit-notify" @click="notifyAdmin">Beri tahu admin</MpButton>
      </MpModalFooter>
    </MpModalContent>
  </MpModal>
</template>

<style>
/* Modal content is teleported — unscoped (CLAUDE.md Pixel rule 4). */
.djp-jit {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-3);
}

.djp-jit__steps {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-2);
  margin: 0;
  padding-left: var(--mp-spacing-6);
  color: var(--mp-colors-text-secondary);
  font-size: var(--mp-font-sizes-md);
  line-height: var(--mp-line-heights-md);
}
</style>
