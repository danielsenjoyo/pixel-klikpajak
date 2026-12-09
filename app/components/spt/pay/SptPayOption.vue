<script setup lang="ts">
import { MpRadio, MpText } from '@mekari/pixel3'

/**
 * One selectable payment option — the option-card pattern of QuotaBlockedModal, pulled out
 * because Bayar & Lapor SPT shows five of them (two methods, three ways to pay a billing).
 * The whole card selects; the radio carries the accessible name.
 */
const props = defineProps<{
  id: string
  /** Radio group name. */
  name: string
  value: string
  selected: string
  title: string
  isDisabled?: boolean
}>()
const emit = defineEmits<{ select: [value: string] }>()

function pick() {
  if (!props.isDisabled) emit('select', props.value)
}
</script>

<template>
  <div
    class="spt-pay-option"
    :class="{ 'spt-pay-option--selected': selected === value, 'spt-pay-option--disabled': isDisabled }"
    @click="pick"
  >
    <div class="spt-pay-option__body">
      <MpText size="label" weight="semiBold">{{ title }}</MpText>
      <slot />
    </div>
    <MpRadio
      :id="id"
      :name="name"
      :value="value"
      :model-value="selected"
      :is-disabled="isDisabled"
      :aria-label="title"
      @update:model-value="pick"
    />
  </div>
</template>

<style>
/* Rendered inside a teleported modal — unscoped (CLAUDE.md Pixel rule 4). */
.spt-pay-option {
  display: flex;
  align-items: flex-start;
  gap: var(--mp-spacing-3);
  padding: var(--mp-spacing-4);
  border: 1px solid var(--mp-colors-border-default);
  border-radius: var(--mp-radii-md);
  cursor: pointer;
}

.spt-pay-option--selected {
  border-color: var(--mp-colors-border-selected);
  background: var(--mp-colors-background-brand);
}

.spt-pay-option--disabled {
  cursor: not-allowed;
}

.spt-pay-option__body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: var(--mp-spacing-1);
  min-width: 0;
}
</style>
