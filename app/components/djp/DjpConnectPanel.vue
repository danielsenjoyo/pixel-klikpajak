<script setup lang="ts">
import {
  MpBanner,
  MpBannerDescription,
  MpBannerIcon,
  MpBannerTitle,
  MpButton,
  MpDrawer,
  MpDrawerBody,
  MpDrawerCloseButton,
  MpDrawerContent,
  MpDrawerFooter,
  MpDrawerHeader,
  MpDrawerOverlay,
  MpFormControl,
  MpFormErrorMessage,
  MpFormLabel,
  MpInput,
  MpSpinner,
  MpText,
} from '@mekari/pixel3'
import {
  CORETAX_STEPS,
  CORETAX_URL,
  ERROR_COPY,
  type EntryPoint,
  PJAP_NAME,
  isKeyFormat,
} from '~/data/djpApiKey'

/**
 * The connect panel (PRD P0-2): two steps in one panel, so the checklist stays on screen
 * while the user is in Coretax in the other tab.
 *
 * Mounted per open and unmounted on close — MpDrawer opens on `is-open` turning true but
 * never closes on it turning false (CLAUDE.md), so the parent `v-if`s this component and
 * the drawer is opened from inside after mount.
 */
const props = defineProps<{
  entry: EntryPoint
  /** Named in the title when the panel was raised by a blocked feature. */
  feature?: string
  companyName: string
}>()
const emit = defineEmits<{ close: [], connected: [] }>()

const { phase, reason, connect, resetConnect, openCoretax } = useDjpApiKey()

const isOpen = ref(false)
onMounted(() => {
  resetConnect()
  isOpen.value = true
})

const value = ref('')
let handOff: ReturnType<typeof setTimeout> | undefined
const input = ref<HTMLElement | null>(null)
const clipboardFailed = ref(false)

const isChecking = computed(() => phase.value === 'checking')
const error = computed(() => (phase.value === 'error' && reason.value ? ERROR_COPY[reason.value] : null))
const isFormatError = computed(() => phase.value === 'error' && reason.value === 'format')

function focusField() {
  input.value?.querySelector('input')?.focus()
}

/**
 * "When the user returns to the Klikpajak tab, the field is focused" (PRD step 2). The
 * user comes back holding a value in the clipboard; landing anywhere else costs a click
 * in a flow that already spans two products.
 */
function onWindowFocus() {
  if (phase.value !== 'success') focusField()
}
onMounted(() => window.addEventListener('focus', onWindowFocus))
onBeforeUnmount(() => {
  window.removeEventListener('focus', onWindowFocus)
  // Closing the panel during the success pause cancels the hand-off back to the caller.
  clearTimeout(handOff)
})

async function check() {
  if (!value.value.trim() || isChecking.value) return
  const ok = await connect(value.value, props.entry)
  if (!ok) {
    // The value stays in the field: it is what the error talks about, and clearing it
    // would also re-run the watcher below and wipe the message that was just shown.
    focusField()
    return
  }
  // Let the success state be read before the panel gets out of the way.
  handOff = setTimeout(() => emit('connected'), 1200)
}

/**
 * No separate "Test" click (P0-2): a value that is key-shaped is checked with DJP the
 * moment it lands in the field, however it got there. A value that is not key-shaped
 * waits for the button, so someone typing is not told they are wrong at every character.
 */
watch(value, (v) => {
  if (phase.value === 'error') resetConnect()
  if (isKeyFormat(v)) check()
})

async function pasteFromClipboard() {
  clipboardFailed.value = false
  try {
    value.value = (await navigator.clipboard.readText()).trim()
    focusField()
  }
  catch {
    // Firefox and an unpermitted Chrome both refuse readText; the manual paste is the fix.
    clipboardFailed.value = true
    focusField()
  }
}

function toCoretax() {
  openCoretax(props.entry)
  window.open(CORETAX_URL, '_blank', 'noopener')
}

function close() {
  isOpen.value = false
  emit('close')
}
</script>

<template>
  <MpDrawer id="djp-connect" :is-open="isOpen" size="md" @close="close">
    <MpDrawerOverlay />
    <MpDrawerContent>
      <MpDrawerHeader>
        Hubungkan API Key PJAP
        <MpDrawerCloseButton id="djp-connect-close" />
      </MpDrawerHeader>

      <MpDrawerBody>
        <div class="djp-connect">
          <MpText size="body-small" color="text.secondary">
            Untuk {{ companyName }}<template v-if="feature">, agar Anda bisa memakai {{ feature }}</template>.
            Kunci dibuat di Coretax oleh Wajib Pajak sendiri — Klikpajak tidak pernah meminta akun Coretax Anda.
          </MpText>

          <!-- Step 1 — the checklist stays visible while the user works in the other tab. -->
          <section class="djp-connect__step">
            <div class="djp-connect__step-head">
              <span class="djp-connect__num" aria-hidden="true">1</span>
              <MpText as="h3" size="label" weight="semiBold">Ambil kunci di Coretax</MpText>
            </div>

            <ol class="djp-connect__steps">
              <li v-for="(step, i) in CORETAX_STEPS" :key="i">
                <template v-if="step.highlight">
                  {{ step.text.split(step.highlight)[0] }}<strong>{{ step.highlight }}</strong>{{ step.text.split(step.highlight)[1] }}
                </template>
                <template v-else>{{ step.text }}</template>
              </li>
            </ol>

            <!-- The single highest-risk step: we are not listed under our own brand. -->
            <MpBanner id="djp-connect-pjap" variant="info">
              <MpBannerIcon id="djp-connect-pjap-icon" />
              <MpBannerTitle id="djp-connect-pjap-title">Klikpajak terdaftar sebagai "{{ PJAP_NAME }}"</MpBannerTitle>
              <MpBannerDescription id="djp-connect-pjap-desc">
                Di daftar PJAP Coretax, nama Klikpajak tidak muncul. Pilih {{ PJAP_NAME }}.
              </MpBannerDescription>
            </MpBanner>

            <MpButton id="djp-connect-coretax" variant="secondary" right-icon="newtab" @click="toCoretax">
              Buka Coretax
            </MpButton>
            <MpText size="label-small" color="text.secondary">
              Coretax terbuka di tab baru pada halaman Nomor Identifikasi Eksternal. Tab API Key PJAP dipilih manual.
            </MpText>
          </section>

          <!-- Step 2 -->
          <section class="djp-connect__step">
            <div class="djp-connect__step-head">
              <span class="djp-connect__num" aria-hidden="true">2</span>
              <MpText as="h3" size="label" weight="semiBold">Tempel di Klikpajak</MpText>
            </div>

            <MpFormControl id="djp-connect-key-control" :is-invalid="isFormatError">
              <MpFormLabel>Nomor Identifikasi (API Key PJAP)</MpFormLabel>
              <div ref="input" class="djp-connect__field">
                <MpInput
                  id="djp-connect-key"
                  :model-value="value"
                  placeholder="contoh: 3f7c21ab-9d4e-4f08-b2a6-57c0d1e9a8b4"
                  :is-disabled="isChecking || phase === 'success'"
                  :is-invalid="isFormatError"
                  is-full-width
                  @update:model-value="value = String($event ?? '')"
                />
                <MpButton
                  id="djp-connect-paste"
                  variant="secondary"
                  left-icon="copy"
                  :is-disabled="isChecking || phase === 'success'"
                  @click="pasteFromClipboard"
                >
                  Tempel
                </MpButton>
              </div>
              <MpFormErrorMessage v-if="isFormatError">{{ ERROR_COPY.format.description }}</MpFormErrorMessage>
            </MpFormControl>

            <MpText v-if="clipboardFailed" size="label-small" color="text.secondary">
              Browser tidak mengizinkan Klikpajak membaca clipboard. Tempel manual dengan Ctrl+V (atau ⌘+V).
            </MpText>

            <p v-if="isChecking" class="djp-connect__checking">
              <MpSpinner id="djp-connect-spinner" size="sm" />
              <MpText as="span" size="body-small" color="text.secondary">Memeriksa kunci ke DJP…</MpText>
            </p>

            <!-- MpBanner caches its slot on mount, so the state is also the key. -->
            <MpBanner v-if="error && !isFormatError" :key="`err-${reason}`" id="djp-connect-error" variant="danger">
              <MpBannerIcon id="djp-connect-error-icon" />
              <MpBannerTitle id="djp-connect-error-title">{{ error.title }}</MpBannerTitle>
              <MpBannerDescription id="djp-connect-error-desc">{{ error.description }}</MpBannerDescription>
            </MpBanner>

            <MpBanner v-if="phase === 'success'" key="ok" id="djp-connect-success" variant="success">
              <MpBannerIcon id="djp-connect-success-icon" />
              <MpBannerTitle id="djp-connect-success-title">API Key PJAP terhubung</MpBannerTitle>
              <MpBannerDescription id="djp-connect-success-desc">
                {{ companyName }} sekarang bisa memakai fitur DJP yang membutuhkan kunci ini.
              </MpBannerDescription>
            </MpBanner>
          </section>
        </div>
      </MpDrawerBody>

      <MpDrawerFooter>
        <MpButton id="djp-connect-cancel" variant="secondary" @click="close">Batal</MpButton>
        <MpButton
          id="djp-connect-submit"
          :is-loading="isChecking"
          :is-disabled="!value.trim() || isChecking || phase === 'success'"
          @click="check"
        >
          Hubungkan
        </MpButton>
      </MpDrawerFooter>
    </MpDrawerContent>
  </MpDrawer>
</template>

<style>
/* Drawer content is teleported, so these cannot be scoped (CLAUDE.md Pixel rule 4). */
.djp-connect {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-6);
}

.djp-connect__step {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-3);
  padding: var(--mp-spacing-4);
  border: 1px solid var(--mp-colors-border-default);
  border-radius: var(--mp-radii-md);
}

.djp-connect__step-head {
  display: flex;
  align-items: center;
  gap: var(--mp-spacing-2);
}

.djp-connect__num {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: var(--mp-radii-full);
  background: var(--mp-colors-background-brand-bold);
  color: var(--mp-colors-text-inverse);
  font-size: var(--mp-font-sizes-sm);
  font-weight: var(--mp-font-weights-semi-bold);
}

.djp-connect__steps {
  display: flex;
  flex-direction: column;
  gap: var(--mp-spacing-2);
  margin: 0;
  padding-left: var(--mp-spacing-6);
  color: var(--mp-colors-text-secondary);
  font-size: var(--mp-font-sizes-md);
  line-height: var(--mp-line-heights-md);
}
.djp-connect__steps strong {
  color: var(--mp-colors-text-default);
  font-weight: var(--mp-font-weights-semi-bold);
}

.djp-connect__field {
  display: flex;
  gap: var(--mp-spacing-2);
  align-items: flex-start;
}
.djp-connect__field > :first-child {
  flex: 1;
  min-width: 0;
}

.djp-connect__checking {
  display: flex;
  align-items: center;
  gap: var(--mp-spacing-2);
  margin: 0;
}
</style>
