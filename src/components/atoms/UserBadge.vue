<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'

import FriendQRModal from '@/components/modals/FriendQRModal.vue'
import { t } from '@/services/i18n'
import { formatFriendID } from '@/services/utils'

const { friendID, pseudo } = defineProps<{
  icon?: string
  pseudo?: string
  language?: string
  friendID: string
  withoutBorder?: boolean
  lastUpdate?: string
  lastSeen?: string
}>()

const formattedFriendID = computed(() => formatFriendID(friendID))

const isQRVisible = ref(false)

const isCopied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | undefined
onUnmounted(() => clearTimeout(copiedTimer))

const copyID = async () => {
  try {
    await navigator.clipboard.writeText(friendID)
  } catch {
    // The browser refused: no tick then, the ID can still be selected
    return
  }
  isCopied.value = true
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => (isCopied.value = false), 2000)
}
</script>

<template>
  <div class="user-badge" :class="{ 'with-border': !withoutBorder }">
    <img v-if="icon && icon !== '000'" :src="`/images/avatars/${icon}.png`" height="40px" alt="" />
    <div>
      <div v-if="pseudo">
        {{ pseudo }} <span v-if="language && false">({{ language }})</span>
      </div>
      <div style="display: flex">
        ID {{ formattedFriendID }}
        <button
          @click="copyID"
          class="copy-button"
          :class="{ 'is-copied': isCopied }"
          :title="isCopied ? t('player.idCopied') : t('player.copyId')"
        >
          <svg
            v-if="isCopied"
            xmlns="http://www.w3.org/2000/svg"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="3"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M4 12l6 6L20 6"></path>
          </svg>
          <svg
            v-else
            xmlns="http://www.w3.org/2000/svg"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
        </button>
        <span class="copied" role="status">{{ isCopied ? t('player.idCopied') : '' }}</span>
        <button @click="isQRVisible = true" class="copy-button" :title="t('player.showQR')">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <rect x="3" y="3" width="7" height="7" rx="1"></rect>
            <rect x="14" y="3" width="7" height="7" rx="1"></rect>
            <rect x="3" y="14" width="7" height="7" rx="1"></rect>
            <path d="M14 14h3v3h-3zM20 14v1M14 20h1M17 17h4v4h-4z"></path>
          </svg>
        </button>
      </div>
      <div v-if="lastUpdate" class="time">
        <span :title="t('player.updatedTitle', { date: lastUpdate })">
          {{ t('player.updated', { date: lastUpdate }) }}
        </span>
        <span v-if="lastSeen" :title="t('player.seenTitle', { date: lastSeen })">
          · {{ t('player.seen', { date: lastSeen }) }}
        </span>
      </div>
    </div>
    <FriendQRModal v-model="isQRVisible" :friendID :pseudo />
  </div>
</template>

<style scoped>
.user-badge {
  background: var(--color-surface);
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 14px;
  color: var(--color-text-muted);
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.user-badge.with-border {
  box-shadow:
    0 1px 3px var(--shadow-color),
    0 0 0 1px var(--ring-color);
}

.time {
  font-size: 11px;
  color: var(--color-text-subtle);
}

.copy-button.is-copied,
.copied {
  color: var(--color-success);
}

.copied:not(:empty) {
  margin-left: 4px;
  font-size: 11px;
}

.copy-button {
  background: none;
  border: none;
  padding: 0;
  margin-left: 6px;
  cursor: pointer;
  color: var(--color-text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
</style>
