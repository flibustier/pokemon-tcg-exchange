<script setup lang="ts">
import { ref, reactive, onUnmounted, computed } from 'vue'

import { t } from '@/services/i18n'

import PlainButton from '@/components/atoms/PlainButton.vue'
import RichText from '@/components/atoms/RichText'
import HorizontalSeparator from '@/components/atoms/HorizontalSeparator.vue'

const REPOSITORY = 'flibustier/pokemon-tcg-exchange'
const CHECK_INTERVAL_MS = 5_000
// GitHub may be down, slow, or change its API again: the player does not pay for it
const AUTO_ACCEPT_AFTER_MS = 60_000

const emit = defineEmits(['success'])

const submitted = ref(false)
const ghUsername = ref('')
const accessCode = ref('')
const wentToGitHub = ref(false)
const errors = reactive({
  accessCode: false,
  ghUsername: false,
})
let checkInterval = 0
let autoAccept = 0
let requests = new AbortController()

// The stars of the player, the last ones first: since July 2026, GitHub only gives the stargazers of
// a repository to its admins. Undefined when GitHub does not say.
const hasStarred = async (username: string, signal: AbortSignal): Promise<boolean | undefined> => {
  try {
    const response = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/starred?per_page=100`,
      // GitHub lets browsers keep the answer for a minute
      { cache: 'no-store', signal },
    )
    if (response.status === 404) return false
    if (!response.ok) return undefined
    const repositories: { full_name: string }[] = await response.json()
    return repositories.some(({ full_name }) => full_name === REPOSITORY)
  } catch {
    return undefined
  }
}

const isAccessCodeValid = computed(() => {
  return accessCode.value.toUpperCase() === 'FRIEND'
})

const stopWaiting = () => {
  submitted.value = false
  clearInterval(checkInterval)
  clearTimeout(autoAccept)
  // An answer about this name must not count for the next one
  requests.abort()
}

const accept = (username: string) => {
  stopWaiting()
  emit('success', username)
}

const submit = async () => {
  errors.ghUsername = false
  errors.accessCode = false

  if (isAccessCodeValid.value) {
    emit('success', '')
    return
  }

  const username = ghUsername.value.trim().replace(/^@/, '')
  if (!username) {
    errors.accessCode = accessCode.value.length > 0
    return
  }

  submitted.value = true
  requests = new AbortController()
  const { signal } = requests
  autoAccept = window.setTimeout(() => accept(username), AUTO_ACCEPT_AFTER_MS)
  const check = async () => {
    const starred = await hasStarred(username, signal)
    if (starred) accept(username)
    return starred
  }
  checkInterval = window.setInterval(check, CHECK_INTERVAL_MS)

  // No star, and the player did not go and give one: no need to wait for it
  if ((await check()) === false && !wentToGitHub.value) {
    stopWaiting()
    errors.ghUsername = true
  }
}

onUnmounted(stopWaiting)
</script>

<template>
  <div v-if="submitted" class="column-center">
    <img src="/images/icons/grid.svg" alt="" height="40" />

    <p>{{ t('beta.checking') }}</p>

    <PlainButton type="button" role="button" @click="stopWaiting">
      {{ t('beta.cancel') }}
    </PlainButton>
  </div>
  <template v-else>
    <p>{{ t('beta.intro') }}</p>

    <span class="github-btn-large" @click="wentToGitHub = true">
      <a
        class="gh-btn"
        :href="`https://github.com/${REPOSITORY}`"
        rel="noopener noreferrer"
        target="_blank"
        :aria-label="t('beta.starLabel')"
      >
        <span class="gh-ico" aria-hidden="true" />
        <span class="gh-text">{{ t('beta.star') }}</span>
      </a>
    </span>

    <div class="form-group">
      <label for="username" class="form-label">{{ t('beta.username') }}</label>
      <input v-model="ghUsername" type="text" id="username" class="form-input" />
      <p v-if="errors.ghUsername && ghUsername.length > 0" class="form-error">
        <RichText text="beta.usernameError">
          <template #mail>
            <a href="mailto:help@pokemon-tcg.exchange?subject=Beta%20Access"
              >help@pokemon-tcg.exchange</a
            >
          </template>
        </RichText>
      </p>
    </div>

    <HorizontalSeparator>{{ t('beta.or') }}</HorizontalSeparator>

    <p><RichText text="beta.codeIntro" /></p>

    <div class="form-group">
      <label for="accessCode" class="form-label">{{ t('beta.code') }}</label>
      <input
        v-model="accessCode"
        type="text"
        id="accessCode"
        class="form-input"
        autocapitalize="characters"
      />
      <p v-if="errors.accessCode" class="form-error">
        {{ t('beta.codeError') }}
      </p>
    </div>

    <PlainButton
      type="submit"
      role="button"
      :disabled="ghUsername.length < 1 && accessCode.length < 3"
      @click="submit"
    >
      {{ t('beta.submit') }}
    </PlainButton>
  </template>
</template>

<style scoped>
.column-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
}

.github-btn-large {
  margin: 0 auto;
}

.gh-btn {
  padding: 3px 10px 3px 8px;
  font-size: 16px;
  line-height: 22px;
  border-radius: 4px;
  color: var(--color-text);
  white-space: nowrap;
  cursor: pointer;
  background-color: var(--color-surface-mute);
  background-image: linear-gradient(
    to bottom,
    var(--color-surface-soft) 0,
    var(--color-surface-mute) 100%
  );
  background-repeat: no-repeat;
  border: 1px solid var(--color-border-strong);
  text-decoration: none;
}
.gh-ico {
  width: 20px;
  height: 20px;
  margin-right: 4px;
  background: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='12 12 40 40'%3e%3cpath fill='%23333' d='M32 13.4c-10.5 0-19 8.5-19 19 0 8.4 5.5 15.5 13 18 1 .2 1.3-.4 1.3-.9v-3.2c-5.3 1.1-6.4-2.6-6.4-2.6-.9-2.1-2.1-2.7-2.1-2.7-1.7-1.2.1-1.1.1-1.1 1.9.1 2.9 2 2.9 2 1.7 2.9 4.5 2.1 5.5 1.6.2-1.2.7-2.1 1.2-2.6-4.2-.5-8.7-2.1-8.7-9.4 0-2.1.7-3.7 2-5.1-.2-.5-.8-2.4.2-5 0 0 1.6-.5 5.2 2 1.5-.4 3.1-.7 4.8-.7 1.6 0 3.3.2 4.7.7 3.6-2.4 5.2-2 5.2-2 1 2.6.4 4.6.2 5 1.2 1.3 2 3 2 5.1 0 7.3-4.5 8.9-8.7 9.4.7.6 1.3 1.7 1.3 3.5v5.2c0 .5.4 1.1 1.3.9 7.5-2.6 13-9.7 13-18.1 0-10.5-8.5-19-19-19z'/%3e%3c/svg%3e")
    0 0/100% 100% no-repeat;
  filter: var(--icon-filter);
}
.gh-btn,
.gh-ico {
  float: left;
}

.form-group {
  position: relative;
}

.form-label {
  display: block;
  margin-bottom: 0.25rem;
  font-size: 14px;
  color: var(--color-text-muted);
}

.form-error {
  color: var(--color-error);
}

.form-input {
  width: 100%;
  padding: 12px 16px;
  border: 1px solid var(--color-border);
  border-radius: 25px;
  font-size: 14px;
  color: var(--color-text-muted);
  background: var(--color-surface);
  box-shadow: 0 1px 3px var(--shadow-color);
  transition: all 0.2s ease;
}

.form-input:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent-shadow);
}

.form-input::placeholder {
  color: var(--color-text-subtle);
}

.form-input:invalid {
  border-color: var(--color-danger);
}
</style>
