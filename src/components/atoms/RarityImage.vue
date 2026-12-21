<script setup lang="ts">
import { computed } from 'vue'
import { rarities } from '@/services/cards'
import { rarityName } from '@/services/i18n'

import diamond from 'pokemon-tcg-pocket-database/dist/images/rarities/diamond.webp?url'
import star from 'pokemon-tcg-pocket-database/dist/images/rarities/star.webp?url'
import shiny from 'pokemon-tcg-pocket-database/dist/images/rarities/shiny-star.webp?url'
import crown from 'pokemon-tcg-pocket-database/dist/images/rarities/crown.webp?url'

const images = {
  diamond,
  star,
  shiny,
  crown,
}

const props = defineProps({
  rarity: {
    type: String,
    required: true,
  },
})

const rarity = computed(() => rarities[props.rarity as keyof typeof rarities])
// Some rarities, like AN, have no symbol to repeat
const count = computed(() => ('count' in rarity.value ? rarity.value.count : 0))

const imgProps = computed(() => {
  let height, width
  if (rarity.value.group === 'Diamond') {
    width = 15
  } else if (rarity.value.group === 'Star') {
    width = 20
  } else if (rarity.value.group === 'Shiny') {
    width = 18
    height = 18
  } else if (rarity.value.group === 'Crown') {
    height = 17
  }

  return {
    src: images[rarity.value.group.toLowerCase() as keyof typeof images],
    alt: rarityName(props.rarity),
    width,
    height,
  }
})
</script>

<template>
  <span :title="rarityName(props.rarity)" style="display: flex">
    <img v-bind="imgProps" v-for="i in count" :key="i" />
  </span>
</template>
