<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import { useRouter } from 'vue-router'

import FriendIDInput from '@/components/atoms/FriendIDInput.vue'
import PlainButton from '@/components/atoms/PlainButton.vue'
import RichText from '@/components/atoms/RichText'
import RarityImage from '@/components/atoms/RarityImage.vue'
import ToggleSwitch from '@/components/atoms/ToggleSwitch.vue'
import AvatarPickerModal from '@/components/modals/AvatarPickerModal.vue'
import BaseModal from '@/components/modals/BaseModal.vue'

import {
  getUserInfo,
  isEmailPending,
  setLogOut,
  setUserInfo,
  userInfo,
  type RarityRule,
} from '@/services/store'
import { changeFriendID, deleteAccount, updateUser } from '@/services/api'
import { serverText, t } from '@/services/i18n'

const MAX_AVATAR_NUMBER = 144
const languages = ['ENG', 'SPA', 'FRA', 'GER', 'ITA', 'POR', 'JPN', 'KOR', 'CHT']

const router = useRouter()

// email and email_status come from the server: they are not settings saved with the others
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const { rarity_rules, email, email_status, ...info } = getUserInfo()

const emailStatusLabel = computed(() => {
  if (userInfo.value.email_status === 'pending') return t('settings.emailPending')
  if (userInfo.value.email_status === 'verified') return t('settings.emailVerified')
  return ''
})

const user = reactive<{
  accept_notifications: boolean
  friend_id: string
  language: string
  has_beta_access: boolean
  pseudo: string
  icon: string
}>({
  pseudo: '',
  icon: '000',
  language: '',
  accept_notifications: true,
  has_beta_access: false,
  ...info,
})

// The friend ID the server has. The session may bring another one than the browser kept, once the
// form is there: without a change by the player, saving the form must not send the old one back.
let savedFriendID = user.friend_id
watch(
  () => userInfo.value.friend_id,
  (friendID) => {
    if (user.friend_id === savedFriendID) user.friend_id = friendID
    savedFriendID = friendID
  },
)

const showIconList = ref(false)
const success = ref(false)
const saveError = ref('')

const rarities = reactive({
  C: true,
  U: true,
  R: true,
  RR: true,
  AR: true,
  SR: true,
  SAR: true,
  S: true,
  SSR: true,
  ...(rarity_rules || []).reduce(
    (acc, rarityRule: RarityRule) => ({
      ...acc,
      [rarityRule.rarity]: rarityRule.enabled === 1,
    }),
    {},
  ),
})

watch(
  () => [user, rarities],
  () => {
    success.value = false
    saveError.value = ''
  },
  { deep: true },
)

const selectedIconUrl = computed(() => `/images/avatars/${user.icon || '000'}.png`)

const configureBeta = () => {
  router.push({ name: 'beta' })
}

const save = async () => {
  saveError.value = ''
  // First and alone: when the server refuses it, nothing is saved
  if (user.friend_id !== savedFriendID) {
    try {
      const result = await changeFriendID(user.friend_id)
      if (result !== 'updated') throw result
    } catch (error) {
      saveError.value = serverText(error)
      return
    }
  }

  const settings = {
    ...getUserInfo(),
    ...user,
    rarity_rules: Object.entries(rarities).map(([key, value]): RarityRule => ({
      rarity: key,
      enabled: value ? 1 : 0,
    })),
  }

  try {
    success.value = (await updateUser(settings)) || false
    // Kept only once the server took them: refused settings would go with every later save
    if (success.value) setUserInfo(settings)
  } catch (error) {
    saveError.value = serverText(error)
  }
}

// The word to type is in the player's language, the server always gets DELETE (api.ts)
const confirmationWord = computed(() => t('deletion.word'))
const showDeletion = ref(false)
const typedConfirmation = ref('')
const isDeleting = ref(false)
const deletionError = ref('')

const openDeletion = () => {
  typedConfirmation.value = ''
  deletionError.value = ''
  showDeletion.value = true
}

const confirmDeletion = async () => {
  if (typedConfirmation.value !== confirmationWord.value || isDeleting.value) return

  isDeleting.value = true
  deletionError.value = ''
  try {
    const result = await deleteAccount()
    if (result === 'deleted') {
      setLogOut()
      window.location.replace('/')
      return
    }
    deletionError.value = serverText(result)
  } catch {
    deletionError.value = t('server.unreachable')
  }
  isDeleting.value = false
}
</script>

<template>
  <form class="friend-form" @submit.prevent="save">
    <h2>{{ t('settings.title') }}</h2>

    <div class="form-group">
      <label for="icon" class="form-label label-center">{{ t('settings.icon') }}</label>
      <button
        type="button"
        id="icon"
        class="selected-icon"
        :class="{ invalid: !user.icon }"
        :title="t('settings.chooseIcon')"
        aria-haspopup="dialog"
        @click="showIconList = true"
      >
        <img :src="selectedIconUrl" :alt="t('settings.selectedIcon')" />
        <svg class="edit-badge" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <path
            fill="currentColor"
            d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zm17.71-10.21a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"
          />
        </svg>
      </button>
      <AvatarPickerModal
        v-model="showIconList"
        v-model:icon="user.icon"
        :count="MAX_AVATAR_NUMBER"
      />
    </div>

    <div class="form-group">
      <label for="friendId" class="form-label">{{ t('settings.friendId') }}</label>
      <FriendIDInput
        v-model="user.friend_id"
        id="friendId"
        class="friend-id"
        :disabled="isEmailPending"
      />
      <p v-if="isEmailPending" class="hint">
        {{ serverText('please confirm your email to change your friend ID') }}
      </p>
    </div>
    <div class="form-group" v-if="userInfo.email">
      <label for="email" class="form-label"
        >{{ t('settings.email') }}
        <span v-if="emailStatusLabel">({{ emailStatusLabel }})</span></label
      >
      <input :value="userInfo.email" type="email" id="email" class="friend-id" :disabled="true" />
    </div>
    <div class="form-group">
      <label for="pseudo" class="form-label">{{ t('settings.pseudo') }}</label>
      <input
        v-model="user.pseudo"
        type="text"
        id="pseudo"
        class="friend-id"
        maxlength="14"
        required
      />
    </div>

    <div class="form-group">
      <label for="language-input" class="form-label">{{ t('settings.cardLanguage') }}</label>
      <select id="language-input" v-model="user.language" class="language-input" required>
        <option value="" disabled>{{ t('settings.select') }}</option>
        <option v-for="language in languages" :key="language" :value="language">
          {{ language }}
        </option>
      </select>
    </div>

    <div class="form-group">
      <label class="form-label">{{ t('settings.rarities') }}</label>

      <ToggleSwitch v-model="rarities.C">
        <RarityImage rarity="C" />
      </ToggleSwitch>
      <ToggleSwitch v-model="rarities.U">
        <RarityImage rarity="U" />
      </ToggleSwitch>
      <ToggleSwitch v-model="rarities.R">
        <RarityImage rarity="R" />
      </ToggleSwitch>
      <ToggleSwitch v-model="rarities.RR">
        <RarityImage rarity="RR" />
      </ToggleSwitch>
      <ToggleSwitch v-model="rarities.AR">
        <RarityImage rarity="AR" />
      </ToggleSwitch>
      <ToggleSwitch
        v-model="rarities.SR"
        @update:model-value="(newValue) => (rarities.SAR = newValue)"
      >
        <RarityImage rarity="SR" />
      </ToggleSwitch>
      <ToggleSwitch v-model="rarities.S">
        <RarityImage rarity="S" />
      </ToggleSwitch>
      <ToggleSwitch v-model="rarities.SSR">
        <RarityImage rarity="SSR" />
      </ToggleSwitch>
    </div>

    <div class="form-group">
      <ToggleSwitch v-model="user.accept_notifications">
        {{ t('settings.notifications') }}
      </ToggleSwitch>

      <ToggleSwitch
        :model-value="user.has_beta_access"
        :disabled="user.has_beta_access"
        @update:model-value="configureBeta"
      >
        {{ t('settings.beta') }}
      </ToggleSwitch>
    </div>

    <PlainButton type="submit" role="button" :disabled="success">{{
      success ? t('settings.saved') : t('settings.save')
    }}</PlainButton>
    <p v-if="saveError" class="save-error" role="alert">
      {{ t('login.error', { error: saveError }) }}
    </p>

    <div class="danger-zone">
      <RouterLink to="/logout" class="danger-button">{{ t('settings.logout') }}</RouterLink>
      <button type="button" class="danger-button" @click="openDeletion">
        {{ t('settings.delete') }}
      </button>
    </div>
  </form>

  <BaseModal v-model="showDeletion" :title="t('deletion.title')">
    <form class="deletion" @submit.prevent="confirmDeletion">
      <p>{{ t('deletion.intro') }}</p>
      <ul>
        <li>{{ t('deletion.cards') }}</li>
        <li>{{ t('deletion.identity') }}</li>
      </ul>
      <p>{{ t('deletion.messages') }}</p>
      <label for="delete-confirmation">
        <RichText text="deletion.type">
          <template #word>
            <strong>{{ confirmationWord }}</strong>
          </template>
        </RichText>
      </label>
      <input
        v-model.trim="typedConfirmation"
        id="delete-confirmation"
        class="friend-id"
        autocomplete="off"
        autocapitalize="characters"
      />
      <button
        type="submit"
        class="danger-button"
        :disabled="typedConfirmation !== confirmationWord || isDeleting"
      >
        {{ isDeleting ? t('deletion.deleting') : t('deletion.submit') }}
      </button>
      <p v-if="deletionError" class="deletion-error" role="alert">
        {{ t('login.error', { error: deletionError }) }}
      </p>
    </form>
  </BaseModal>
</template>

<style scoped>
h2,
.label-center {
  text-align: center;
}

.friend-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 400px;
  margin: 0 auto;
  padding: 24px;
  background: var(--color-surface-soft);
  border-radius: 12px;
  box-shadow: 0 4px 8px var(--shadow-color);
  border: 1px solid var(--color-border);
  transition: all 0.3s ease;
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

.hint {
  margin-top: 0.25rem;
  font-size: 14px;
  color: var(--color-text-muted);
}

.friend-id,
.email-input,
.password-input,
.language-input {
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

.friend-id:focus,
.email-input:focus,
.password-input:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent-shadow);
}

.friend-id::placeholder,
.email-input::placeholder,
.password-input::placeholder {
  color: var(--color-text-subtle);
}

/* Invalid state styling */
.friend-id:invalid,
.email-input:invalid,
.selected-icon.invalid,
.language-input:invalid {
  border-color: var(--color-danger);
}

.selected-icon {
  position: relative;
  width: 90px;
  height: 90px;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 0;
  cursor: pointer;
  margin: 0 auto;
  border: 1px solid var(--primary-color);
  border-radius: 100%;
  background: none;
  transition: transform 0.15s ease;
}

.selected-icon:hover {
  transform: scale(1.04);
}

.selected-icon img {
  max-width: 100%;
  max-height: 100%;
  border-radius: 100%;
}

/* Tells the avatar can be changed */
.edit-badge {
  position: absolute;
  right: -2px;
  bottom: -2px;
  box-sizing: content-box;
  padding: 5px;
  border: 2px solid var(--color-surface);
  border-radius: 100%;
  background: var(--primary-color);
  color: var(--on-accent);
}

.danger-zone {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 0.5rem;
  padding-top: 1rem;
  border-top: 1px solid var(--color-border);
}

.danger-button {
  display: inline-block;
  padding: 8px 20px;
  border: 1px solid var(--color-danger);
  border-radius: 25px;
  background: var(--color-surface);
  color: var(--color-danger);
  font-family: inherit;
  font-size: 14px;
  line-height: normal;
  text-decoration: none;
  cursor: pointer;
}

.danger-button:hover:not(:disabled) {
  background: var(--color-danger);
  color: var(--color-surface);
}

.danger-button:disabled {
  border-color: var(--color-border);
  color: var(--color-text-subtle);
  cursor: not-allowed;
}

.deletion {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-width: 420px;
}

.deletion ul {
  padding-left: 1.5rem;
}

.save-error {
  text-align: center;
}

.save-error,
.deletion-error {
  color: var(--color-danger);
}
</style>
