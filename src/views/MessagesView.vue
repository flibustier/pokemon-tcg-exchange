<script setup lang="ts">
import { onMounted, ref, computed, watch, onUnmounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import type { Message } from '@/types'

import { formatDate, playerIDOf } from '@/services/utils'
import { cards, type Card } from '@/services/cards'
import { cardName, searchable, serverText, t } from '@/services/i18n'
import { discussions, drafts, isEmailPending } from '@/services/store'
import { getMessages, getProposals, postMessage, refreshDiscussions } from '@/services/api'

import RichText from '@/components/atoms/RichText'
import UserBadge from '@/components/atoms/UserBadge.vue'
import CardImageAndModal from '@/components/molecules/CardImageAndModal.vue'
import ExchangeIcon from '@/components/icons/ExchangeIcon.vue'
import CenteredLayout from '@/layouts/CenteredLayout.vue'

const route = useRoute()
const router = useRouter()

const discussionID = computed(() =>
  Array.isArray(route.params.id) ? route.params.id[0] : route.params.id,
)

const messages = ref([] as Message[])
const isSending = ref(false)
const showMobileDiscussions = ref(false)

const composedMessage = computed({
  get: () => drafts.value[discussionID.value ?? ''] ?? '',
  set: (message) => {
    if (message) drafts.value[discussionID.value ?? ''] = message
    else delete drafts.value[discussionID.value ?? '']
  },
})

const currentDiscussion = computed(
  () =>
    discussions.value.find((discussion) => playerIDOf(discussion) === discussionID.value) ??
    // A link kept from before the player IDs
    discussions.value.find((discussion) => discussion.friend_id === discussionID.value),
)

// Such a link leads to the conversation with the account
watch(
  currentDiscussion,
  (discussion) => {
    if (!discussion || playerIDOf(discussion) === discussionID.value) return
    router.replace({ name: 'message', params: { id: playerIDOf(discussion) } })
  },
  { immediate: true },
)

// To add the player in the game. Before the first message, the proposals give it.
const friendID = computed(() => {
  if (currentDiscussion.value) return currentDiscussion.value.friend_id
  if (typeof route.query.f === 'string') return route.query.f
  return /^\d{16}$/.test(discussionID.value ?? '') ? discussionID.value : undefined
})

// A draft kept from before the player IDs is under the friend ID
watch(
  [discussionID, friendID],
  ([id, former]) => {
    if (!id || !former || id === former || !drafts.value[former]) return
    if (!drafts.value[id]) drafts.value[id] = drafts.value[former]
    delete drafts.value[former]
  },
  { immediate: true },
)

// The messages of a player who deleted their account stay readable, nobody can answer them any more.
// `deleted-<id>` is their address in a link kept from before the player IDs.
const isDeletedID = (id?: string) => !!id?.startsWith('deleted-')
const isCounterpartDeleted = computed(
  () => !!currentDiscussion.value?.deleted || isDeletedID(discussionID.value),
)

const navigateToDiscussion = async (playerID: string) => {
  showMobileDiscussions.value = false
  await router.push({ name: 'message', params: { id: playerID } })
}

const sendMessage = async () => {
  if (isSending.value || composedMessage.value.length < 1) return

  isSending.value = true
  // The player may open another conversation before the server answers
  const to = discussionID.value as string
  const message = composedMessage.value
  try {
    const response = await postMessage(to, message)
    if (response === 'created') {
      if (drafts.value[to] === message) delete drafts.value[to]
      await refresh()
    } else if (discussionID.value === to) {
      messages.value.push({
        from: 'error',
        to,
        message: serverText(response),
        sent: new Date().toISOString(),
        read: null,
      })
    }
  } finally {
    isSending.value = false
  }
}

const refresh = async () => {
  if (discussionID.value) {
    const oldLength = messages.value.length
    const from = discussionID.value
    const received = await getMessages(from)
    // Another conversation was opened in the meantime
    if (discussionID.value !== from) return
    messages.value = received.reverse()
    const newLength = messages.value.length

    /* disable beta access temporarily (import getUserInfo from the store again to restore it)
    if (messages.value.length === 0 && !getUserInfo().has_beta_access) {
      router.push({ name: 'beta' })
    }
    */
    if (currentDiscussion.value?.read === false) {
      await refreshDiscussions()
    }

    if (oldLength !== newLength) {
      // scroll to last message
      nextTick(() => {
        const messagesContainer = document.querySelector('.chat-messages')
        if (messagesContainer) {
          messagesContainer.scrollTop = messagesContainer.scrollHeight
        }
      })
    }
  }
}
watch(discussionID, refresh)

const proposalsCards = ref([] as Card[])
watch(
  discussionID,
  async () => {
    if (proposalsCards.value.length > 0) {
      proposalsCards.value = []
    }

    if (discussionID.value && !isDeletedID(discussionID.value)) {
      const proposals = await getProposals(discussionID.value)
      proposals.forEach(({ card_wanted, card_to_give }) => {
        const card1 = cards.find((card) => card.id === card_wanted)
        if (card1 && !proposalsCards.value.find((card) => card.id === card1.id)) {
          proposalsCards.value.push(card1)
        }
        const card2 = cards.find((card) => card.id === card_to_give)
        if (card2 && !proposalsCards.value.find((card) => card.id === card2.id)) {
          proposalsCards.value.push(card2)
        }
      })
    }
  },
  { immediate: true },
)

// The whole name only: "Mewtwo" does not name Mew, nor "Mega-Charizard" Charizard
const namesCard = (text: string, name: string) => {
  const isPartOfWord = (letter = '') => /[\p{L}\p{N}-]/u.test(letter)
  for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + 1)) {
    if (!isPartOfWord(text[at - 1]) && !isPartOfWord(text[at + name.length])) return true
  }
  return false
}

const findCardsInMessage = (message: string) => {
  // search by ID
  const cardIDRegex = /([a-zA-Z][0-9][abAB]?\-[0-9]{1,3})/g
  const cardRefs = []
  let match
  while ((match = cardIDRegex.exec(message)) !== null) {
    const cardID = match[1].toUpperCase()

    const card = cards.find((card) => card.id === cardID)
    if (card) {
      cardRefs.push(card)
    }
  }

  // search by name, whatever is around it: "Beedrill?", "(Raichu)"
  const text = searchable(message)
  cardRefs.push(
    ...proposalsCards.value.filter((card) =>
      [cardName(card), card.name].some((name) => namesCard(text, searchable(name))),
    ),
  )

  return [...new Set(cardRefs)]
}
const enhancedMessages = computed(() => {
  return messages.value.map((message, index) => {
    const isFromMe = ['me', 'error'].includes(message.from)
    return {
      ...message,
      images: findCardsInMessage(message.message),
      formattedSentDate: formatDate(message.sent),
      isFromMe,
      formattedReadDate:
        message.read &&
        isFromMe &&
        (index === messages.value.length - 1 || messages.value[index + 1].read === null)
          ? formatDate(message.read)
          : null,
    }
  })
})

let refreshInterval: number
onMounted(async () => {
  await refreshDiscussions()

  if (!discussionID.value && discussions.value.length > 0) {
    await navigateToDiscussion(playerIDOf(discussions.value[0]))
  }
  refresh()
  // 10 seconds = 10 * 1000 ms
  refreshInterval = window.setInterval(refresh, 10 * 1000)
})
onUnmounted(() => {
  clearInterval(refreshInterval)
})
</script>

<template>
  <CenteredLayout v-if="!discussionID && discussions.length === 0">
    <h2>
      <RichText text="messages.none">
        <template #link="{ text }">
          <router-link to="/account/proposals">{{ text }}</router-link>
        </template>
      </RichText>
    </h2>
  </CenteredLayout>
  <div v-else class="messenger">
    <div
      v-if="discussions.length > 0"
      class="discussions"
      :class="{ 'hidden-mobile': !showMobileDiscussions }"
    >
      <div v-if="false" class="search-bar">
        <input type="text" placeholder="Rechercher dans Messenger" />
      </div>
      <ul class="discussion-list">
        <li
          v-for="discussion in discussions"
          :key="playerIDOf(discussion)"
          class="discussion-item"
          :class="{
            active: discussion === currentDiscussion,
            unread: discussion.read === false,
          }"
          @click="navigateToDiscussion(playerIDOf(discussion))"
        >
          <img
            v-if="discussion.avatar && discussion.avatar !== ''"
            :src="`/images/avatars/${discussion.avatar}.png`"
            class="avatar"
            height="40px"
            alt=""
          />
          <div v-else-if="discussion.deleted" class="avatar">?</div>
          <div v-else class="avatar">{{ discussion.friend_id.slice(-4) }}</div>
          <div class="content">
            <div v-if="discussion.deleted" class="name deleted">
              {{ t('messages.deletedPlayer') }}
            </div>
            <div v-else-if="discussion.pseudo && discussion.pseudo !== ''" class="name">
              {{ discussion.pseudo }}
              <span class="language" v-if="discussion.language !== ''"
                >({{ discussion.language }})</span
              >
            </div>
            <div v-else class="name">{{ discussion.friend_id }}</div>
            <div class="last-message">
              {{ discussion.last_message }}
              <span v-if="discussion.last_message.length === 25">…</span>
            </div>
            <div class="time">
              {{ formatDate(discussion.last_message_date) }}
            </div>
          </div>
        </li>
      </ul>
    </div>
    <div class="chat" :class="{ 'hidden-mobile': showMobileDiscussions }">
      <div class="chat-header">
        <div v-if="discussions.length > 0" class="actions show-mobile">
          <button :title="t('messages.list')" @click="showMobileDiscussions = true">
            <svg
              viewBox="6 6 24 24"
              fill="currentColor"
              width="20"
              height="20"
              aria-hidden="true"
              style="--color: var(--primary-color)"
              overflow="visible"
            >
              <path
                d="M17.634 11.384a1.25 1.25 0 0 0-1.768-1.768l-7.5 7.5a1.25 1.25 0 0 0 0 1.768l7.5 7.5a1.25 1.25 0 0 0 1.768-1.768l-4.94-4.94a.25.25 0 0 1 .177-.426H26.75a1.25 1.25 0 1 0 0-2.5H12.871a.25.25 0 0 1-.177-.427l4.94-4.94z"
              ></path>
            </svg>
          </button>
        </div>
        <div v-if="isCounterpartDeleted" class="name deleted">
          {{ t('messages.deletedPlayer') }}
        </div>
        <UserBadge
          v-else-if="friendID"
          :icon="currentDiscussion?.avatar || (route.query.i as string)"
          :pseudo="currentDiscussion?.pseudo || (route.query.p as string)"
          :friendID
          without-border
        />
        <div v-if="!isCounterpartDeleted" class="actions">
          <RouterLink
            :to="{ name: 'proposals', query: { id: discussionID } }"
            :title="t('messages.commonProposals')"
          >
            <ExchangeIcon class="exchange-icon" aria-hidden="true" />
          </RouterLink>
          <button v-if="false" class="more">...</button>
        </div>
      </div>
      <div class="chat-messages">
        <div v-if="false" class="message message-file">
          <a href="#" download="Menu.pdf">Menu.pdf</a>
          <span>2 Mo</span>
        </div>
        <div
          v-for="(message, index) in enhancedMessages"
          :key="index"
          class="message"
          :class="{
            'message-sent': message.isFromMe,
            'message-error': message.from === 'error',
          }"
          :title="
            message.read
              ? t('messages.titleRead', {
                  sent: message.formattedSentDate,
                  read: formatDate(message.read),
                })
              : t('messages.titleUnread', { sent: message.formattedSentDate })
          "
        >
          <div class="message-image-container" v-if="message.images.length > 0">
            <CardImageAndModal v-for="(card, index) in message.images" :key="index" :card />
          </div>
          <p>{{ message.message }}</p>
          <div class="time">
            {{
              message.formattedReadDate
                ? t('messages.sentSeen', {
                    sent: message.formattedSentDate,
                    seen: message.formattedReadDate,
                  })
                : message.formattedSentDate
            }}
          </div>
        </div>
      </div>
      <p v-if="isCounterpartDeleted" class="chat-closed">
        {{ t('messages.closed') }}
      </p>
      <p v-else-if="isEmailPending" class="chat-closed">
        {{ t('messages.confirmEmail') }}
      </p>
      <div v-else class="chat-input">
        <input
          type="text"
          :placeholder="t('messages.placeholder')"
          v-model="composedMessage"
          maxlength="1000"
          @keypress.enter="sendMessage"
        />
        <button
          class="send"
          @click="sendMessage"
          :disabled="composedMessage.length < 1 || isSending"
        >
          <svg height="20px" viewBox="0 0 24 24" width="20px">
            <title>{{ t('messages.send') }}</title>
            <path
              d="M16.6915026,12.4744748 L3.50612381,13.2599618 C3.19218622,13.2599618 3.03521743,13.4170592 3.03521743,13.5741566 L1.15159189,20.0151496 C0.8376543,20.8006365 0.99,21.89 1.77946707,22.52 C2.41,22.99 3.50612381,23.1 4.13399899,22.8429026 L21.714504,14.0454487 C22.6563168,13.5741566 23.1272231,12.6315722 22.9702544,11.6889879 C22.8132856,11.0605983 22.3423792,10.4322088 21.714504,10.118014 L4.13399899,1.16346272 C3.34915502,0.9 2.40734225,1.00636533 1.77946707,1.4776575 C0.994623095,2.10604706 0.8376543,3.0486314 1.15159189,3.99121575 L3.03521743,10.4322088 C3.03521743,10.5893061 3.34915502,10.7464035 3.50612381,10.7464035 L16.6915026,11.5318905 C16.6915026,11.5318905 17.1624089,11.5318905 17.1624089,12.0031827 C17.1624089,12.4744748 16.6915026,12.4744748 16.6915026,12.4744748 Z"
              fill="var(--active-color)"
            ></path>
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
a {
  color: var(--primary-color);
  text-decoration: none;
}
h2 {
  text-align: center;
}

.messenger {
  display: flex;
  gap: 1rem;
  height: calc(100dvh - 175px);
}
.discussions {
  width: 300px;
  min-width: fit-content;
  background: var(--color-surface);
  border-radius: 12px;
  box-shadow:
    0 2px 8px var(--shadow-color),
    0 0 0 1px var(--ring-color);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.search-bar {
  padding: 0.5rem 1rem;
  border-bottom: 1px solid var(--color-border);
}
.search-bar input {
  width: 100%;
  padding: 0.5rem;
  border-radius: 8px;
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface);
  color: var(--color-text);
}
.discussion-list {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow-y: auto;
}
.discussion-item {
  display: flex;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  cursor: pointer;
  border-left: 4px solid transparent;
  align-items: center;
}
.discussion-item.active {
  background: var(--active-color);
  border-left-color: var(--primary-color);
}
.discussion-item.unread {
  .name,
  .language,
  .last-message,
  .time {
    font-weight: bold;
  }
}
.language {
  font-size: 0.8rem;
}
.avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--color-surface-mute);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: bold;
  color: var(--color-text);
  font-size: 1rem;
  flex-shrink: 0;
}
.content {
  display: flex;
  flex-direction: column;
}
.last-message {
  font-size: 0.875rem;
  color: var(--color-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.time {
  font-size: 0.75rem;
  color: var(--color-text-subtle);
  flex-shrink: 0;
}
.chat {
  flex-grow: 1;
  background: var(--color-surface);
  border-radius: 12px;
  box-shadow:
    0 2px 8px var(--shadow-color),
    0 0 0 1px var(--ring-color);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.chat-header {
  display: flex;
  align-items: center;
  padding: 1rem;
  border-bottom: 1px solid var(--color-border);
  justify-content: space-between;
}
.chat-header .avatar {
  width: 50px;
  height: 50px;
  font-size: 1.25rem;
}
.chat-header .name {
  font-weight: bold;
  font-size: 1.25rem;
  flex-grow: 1;
}
.chat-header .status {
  font-size: 0.875rem;
  color: var(--color-text-muted);
}
.chat-header .actions button {
  background: none;
  border: none;
  cursor: pointer;
  margin-left: 0.5rem;
  display: flex;
}
.exchange-icon {
  display: block;
  width: 28px;
  height: 28px;
  color: var(--color-text);
}
.chat-messages {
  flex-grow: 1;
  padding: 1rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.message {
  max-width: 80%;
  background: var(--color-surface-mute);
  padding: 0.75rem 1rem;
  border-radius: 12px;
  word-wrap: break-word;
}
.message-sent {
  background-color: var(--active-color);
  align-self: flex-end;
}
.message-sent.message-error {
  background-color: var(--color-error-bubble);
}
.message-image {
  max-width: 100%;
  border-radius: 12px;
}
.message-image-container {
  display: flex;
  gap: 0.5rem;
  overflow-x: scroll;
}
.message-file {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  background: var(--color-surface-strong);
  padding: 0.5rem 1rem;
  border-radius: 12px;
  max-width: 40%;
}
.message-file a {
  color: var(--color-text);
  text-decoration: none;
  font-weight: bold;
}
.name.deleted {
  font-style: italic;
  color: var(--color-text-muted);
}
.chat-closed {
  padding: 0.75rem 1rem;
  border-top: 1px solid var(--color-border);
  color: var(--color-text-muted);
  text-align: center;
}
.chat-input {
  padding: 0.5rem 1rem;
  border-top: 1px solid var(--color-border);
  display: flex;
  gap: 0.5rem;
}
.chat-input input {
  flex-grow: 1;
  padding: 0.5rem;
  border-radius: 8px;
  border: 1px solid var(--color-border-strong);
  background: var(--color-surface);
  color: var(--color-text);
}
.chat-input .send {
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 8px;
  padding: 0 1rem;
  cursor: pointer;
  display: flex;
  align-items: center;
}
.chat-input .send:disabled {
  background: var(--color-border-strong);
  cursor: not-allowed;
  color: var(--color-text-muted);
  opacity: 0.5;
}

.show-mobile {
  display: none;
}

@media (max-width: 768px) {
  .show-mobile {
    display: flex;
  }
  .hidden-mobile {
    display: none;
  }
  .discussions {
    width: 100%;
  }
}
</style>
