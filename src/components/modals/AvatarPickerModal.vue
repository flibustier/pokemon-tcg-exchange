<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from 'vue'

import { t } from '@/services/i18n'

// The avatars to pick from: a sheet coming up from the bottom on a phone, a window elsewhere. A
// native dialog: Escape and a tap on the backdrop close it, the focus stays inside.

defineProps<{ count: number }>()

const isVisible = defineModel<boolean>({ default: false })
const icon = defineModel<string>('icon', { default: '000' })

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const grid = useTemplateRef<HTMLElement>('grid')

const avatarId = (n: number) => String(n).padStart(3, '0')
// Older accounts store '1' for '001'
const isPicked = (n: number) => Number(icon.value) === n

watch(isVisible, async (visible) => {
  const element = dialog.value
  if (!element) return
  if (!visible) {
    if (element.open) element.close()
    return
  }
  if (!element.open) element.showModal()
  // The grid is only drawn while open, so its images load when the player opens it
  await nextTick()
  const picked = grid.value?.querySelector<HTMLElement>('[aria-pressed="true"]')
  if (grid.value && picked) {
    grid.value.scrollTop = picked.offsetTop - (grid.value.clientHeight - picked.offsetHeight) / 2
  }
})

const pick = (n: number) => {
  icon.value = avatarId(n)
  isVisible.value = false
}

// The content covers the whole dialog: a click on the dialog itself is a click on the backdrop
const closeOnBackdrop = (event: MouseEvent) => {
  if (event.target === dialog.value) isVisible.value = false
}
</script>

<template>
  <dialog
    ref="dialog"
    class="avatar-picker"
    aria-labelledby="avatar-picker-title"
    @close="isVisible = false"
    @click="closeOnBackdrop"
  >
    <header class="picker-header">
      <h2 id="avatar-picker-title">{{ t('settings.chooseIcon') }}</h2>
      <button
        type="button"
        class="close"
        :title="t('modal.close')"
        :aria-label="t('modal.close')"
        @click="isVisible = false"
      />
    </header>
    <div v-if="isVisible" ref="grid" class="grid">
      <button
        v-for="n in count"
        :key="n"
        type="button"
        class="avatar"
        :aria-pressed="isPicked(n)"
        :aria-label="`${t('settings.icon')} ${n}`"
        @click="pick(n)"
      >
        <img
          :src="`/images/avatars/${avatarId(n)}.png`"
          alt=""
          width="128"
          height="128"
          loading="lazy"
          decoding="async"
        />
      </button>
    </div>
  </dialog>
</template>

<style scoped>
.avatar-picker {
  width: min(38rem, calc(100% - 2rem));
  max-width: none;
  max-height: min(80dvh, 46rem);
  /* base.css sets every margin to 0: back to the centre of the screen */
  margin: auto;
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: 1.25rem;
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: 0 1rem 3rem var(--shadow-color);
  overflow: hidden;
}

.avatar-picker[open] {
  display: flex;
  flex-direction: column;
}

.avatar-picker::backdrop {
  background: rgb(0 0 0 / 0.55);
}

.picker-header {
  position: relative;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 1.25rem 0.75rem;
  border-bottom: 1px solid var(--color-border);
}

.picker-header h2 {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 600;
}

.close {
  flex: none;
  width: 2.25rem;
  height: 2.25rem;
  padding: 0;
  border: 1px solid var(--primary-color);
  border-radius: 50%;
  background: none;
  color: var(--primary-color);
  font-size: 1.25rem;
  line-height: 1;
  cursor: pointer;
}

.close::after {
  content: '\00d7';
}

.close:hover {
  background: var(--color-surface-mute);
}

.grid {
  position: relative;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(4.5rem, 1fr));
  gap: 0.75rem;
  padding: 1rem 1.25rem 1.5rem;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.avatar {
  position: relative;
  aspect-ratio: 1;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: var(--color-surface-mute);
  cursor: pointer;
  transition: transform 0.15s ease;
}

.avatar img {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 50%;
}

.avatar:hover {
  transform: scale(1.06);
}

.avatar:focus-visible {
  outline: 3px solid var(--accent);
  outline-offset: 2px;
}

.avatar[aria-pressed='true'] {
  outline: 3px solid var(--primary-color);
  outline-offset: 3px;
}

.avatar[aria-pressed='true']::after {
  content: '\2713';
  position: absolute;
  right: -0.25rem;
  bottom: -0.25rem;
  display: grid;
  place-items: center;
  width: 1.4rem;
  height: 1.4rem;
  border: 2px solid var(--color-surface);
  border-radius: 50%;
  background: var(--primary-color);
  color: var(--on-accent);
  font-size: 0.8rem;
  font-weight: bold;
}

/* A phone: a sheet from the bottom of the screen, as wide as it */
@media (max-width: 40rem) {
  .avatar-picker {
    width: 100%;
    max-height: 85dvh;
    margin: auto 0 0;
    border-width: 1px 0 0;
    border-radius: 1.25rem 1.25rem 0 0;
  }

  .picker-header {
    padding-top: 1.5rem;
  }

  /* The handle of the sheet */
  .picker-header::before {
    content: '';
    position: absolute;
    top: 0.5rem;
    left: 50%;
    width: 2.5rem;
    height: 0.25rem;
    border-radius: 1rem;
    background: var(--color-border-strong);
    transform: translateX(-50%);
  }

  /* Five columns from 360 px wide */
  .grid {
    grid-template-columns: repeat(auto-fill, minmax(3.5rem, 1fr));
    padding: 1rem 1rem calc(1.5rem + env(safe-area-inset-bottom));
  }
}

@media (prefers-reduced-motion: no-preference) {
  .avatar-picker[open] {
    animation: appear 0.18s ease-out;
  }
}

@media (prefers-reduced-motion: no-preference) and (max-width: 40rem) {
  .avatar-picker[open] {
    animation: slide-up 0.22s ease-out;
  }
}

@keyframes appear {
  from {
    opacity: 0;
    transform: scale(0.96);
  }
}

@keyframes slide-up {
  from {
    transform: translateY(100%);
  }
}
</style>
