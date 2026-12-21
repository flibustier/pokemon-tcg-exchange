<script setup lang="ts">
import { computed } from 'vue'

import RarityImage from '@/components/atoms/RarityImage.vue'

import { rarityName, t } from '@/services/i18n'

const props = defineProps<{
  cards: { rarity: string }[]
  languages?: string[]
  pseudonyms?: string[]
  // In a header that stays on screen: two rows on a phone, the rarities scroll sideways
  compact?: boolean
}>()

const filters = defineModel<{
  raritySelection: string[]
  languageSelection?: string[]
  pseudonymSelection?: string[]
  hideUnavailable?: boolean
  hideEmpty?: boolean
  cardName?: string
}>({
  required: true,
})

// Anomalies have no symbol to show on a badge
const rarityOptions = computed(() => {
  const all = new Set(props.cards.map(({ rarity }) => (rarity === 'SAR' ? 'SR' : rarity)))
  all.delete('AN')
  return Array.from(all)
})

const toggle =
  (filterList: 'raritySelection' | 'languageSelection' | 'pseudonymSelection') =>
  (toToggle: string) => {
    if (!filters.value[filterList]) {
      console.warn(`${filterList} not found in v-model of CardsFilters`)
      return
    }
    if (filters.value[filterList].includes(toToggle)) {
      filters.value[filterList] = filters.value[filterList].filter((entry) => entry !== toToggle)
    } else {
      filters.value[filterList].push(toToggle)
    }
  }

const toggleRarity = (rarity: string) => {
  // Ensure SR and SAR are toggled together
  if (rarity === 'SR') {
    toggle('raritySelection')('SAR')
  }
  toggle('raritySelection')(rarity)
}
// Nothing selected shows everything
const isShown = (selection: string[] | undefined, entry: string) =>
  !selection?.length || selection.includes(entry)

const toggleLanguage = toggle('languageSelection')
const togglePseudonym = toggle('pseudonymSelection')
</script>

<template>
  <div class="filters" :class="{ compact }">
    <span class="filters__title">{{ t('filters.title') }}</span>

    <div class="rarities">
      <button
        type="button"
        class="badge"
        :class="{ 'is-active': isShown(filters.raritySelection, rarity) }"
        v-for="rarity in rarityOptions"
        :key="rarity"
        :title="rarityName(rarity)"
        :aria-label="rarityName(rarity)"
        :aria-pressed="filters.raritySelection.includes(rarity)"
        @click="toggleRarity(rarity)"
      >
        <RarityImage :rarity />
      </button>
    </div>
    <button
      type="button"
      v-if="filters.hideUnavailable != undefined"
      class="badge badge--unavailable"
      :class="{ 'is-active': !filters.hideUnavailable }"
      :title="t('filters.showRestricted')"
      :aria-label="t('filters.showRestricted')"
      :aria-pressed="!filters.hideUnavailable"
      @click="filters.hideUnavailable = !filters.hideUnavailable"
    >
      🚫
    </button>
    <button
      type="button"
      v-if="filters.hideEmpty != undefined"
      class="badge badge--unavailable"
      :class="{ 'is-active': !filters.hideEmpty }"
      :title="t('filters.showEmpty')"
      :aria-label="t('filters.showEmpty')"
      :aria-pressed="!filters.hideEmpty"
      @click="filters.hideEmpty = !filters.hideEmpty"
    >
      0️⃣
    </button>
    <template v-if="languages">
      <button
        type="button"
        class="badge"
        :class="{ 'is-active': isShown(filters.languageSelection, language) }"
        v-for="language in languages"
        :key="language"
        :aria-pressed="filters.languageSelection?.includes(language)"
        @click="toggleLanguage(language)"
      >
        {{ language }}
      </button>
    </template>
    <div class="search">
      <input
        v-model="filters.cardName"
        class="input-search"
        type="text"
        :placeholder="t('filters.search')"
        :aria-label="t('filters.search')"
      />
    </div>
  </div>
  <div class="filters" v-if="pseudonyms">
    <span class="filters__title">{{ t('filters.players') }}</span>
    <button
      type="button"
      class="badge"
      :class="{ 'is-active': isShown(filters.pseudonymSelection, pseudonym) }"
      v-for="pseudonym in pseudonyms"
      :key="pseudonym"
      :aria-pressed="filters.pseudonymSelection?.includes(pseudonym)"
      @click="togglePseudonym(pseudonym)"
    >
      {{ pseudonym }}
    </button>
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 0.5rem;
}

.filters:not(:first-child) {
  margin-top: 0.5rem;
}

/* The badges take part in the row of the filters, as if there was no box around them */
.rarities {
  display: contents;
}

.search {
  margin-left: 0.5rem;
}

.badge {
  background: none;
  color: inherit;
  font: inherit;
  height: 25px;
  padding: 0.4rem;
  border: 1px solid var(--color-border-strong);
  border-radius: 0.5rem;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
  display: flex;
  align-items: center;
}

.badge:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.badge--unavailable {
  margin-left: 0.5rem;
  height: 30px;
}

.badge.is-active {
  background-color: var(--active-color);
  box-shadow:
    0 2px 8px 0 var(--shadow-tinted-strong),
    inset 0 2px 8px 0 var(--shadow-tinted-strong);
  border-color: transparent;
}

.input-search {
  height: 30px;
  padding: 0 0.5rem;
  border-radius: 1rem;
  border: 1px solid var(--color-search-border);
  background: var(--color-surface);
  color: var(--color-text);
}

@media (max-width: 700px) {
  .compact {
    width: 100%;

    .filters__title {
      display: none;
    }

    .rarities {
      display: flex;
      order: 1;
      flex: 0 0 100%;
      gap: 0.4rem;
      /* Room for the shadows and the focus ring, that scrolling cuts */
      padding: 4px;
      overflow-x: auto;
      scrollbar-width: none;

      .badge {
        flex: none;
      }
    }

    .search {
      order: -1;
      flex: 1;
      margin-left: 0;
    }

    .input-search {
      width: 100%;
    }

    .badge--unavailable {
      margin-left: 0;
    }
  }
}
</style>
