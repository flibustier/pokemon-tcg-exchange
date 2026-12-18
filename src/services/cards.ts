import allCards from 'pokemon-tcg-pocket-database/dist/cards.no-image.min.json' with { type: 'json' }
import sets from 'pokemon-tcg-pocket-database/dist/sets.json' with { type: 'json' }
import rarities from 'pokemon-tcg-pocket-database/dist/rarities.json' with { type: 'json' }

const isProduction = import.meta.env.PROD
const CDN_URL = isProduction ? 'https://cdn.pokemon-tcg.exchange' : ''

const cardCountBySet = new Map<string, number>()
for (const card of allCards) cardCountBySet.set(card.set, (cardCountBySet.get(card.set) ?? 0) + 1)

// The latest first. A special set out the same day as a main one comes after it (C1, then SP1):
// the bigger set first.
export const allSets = Object.values(sets)
  .flat()
  .sort(
    (a, b) =>
      b.releaseDate.localeCompare(a.releaseDate) ||
      (cardCountBySet.get(b.code) ?? 0) - (cardCountBySet.get(a.code) ?? 0),
  )
  .map((set) => ({
    ...set,
    code: set.code.toUpperCase(),
    imagePath: `/images/sets/LOGO_expansion_${set.code}_en_US.webp`,
  }))

export const cards = allCards.map((card) => ({
  ...card,
  set: card.set.toUpperCase(),
  id: card.set.toUpperCase() + '-' + card.number,
  imagePaths: {
    thumbnail: `${CDN_URL}/images/thumbnails/${card.set}/${card.number}.webp`,
    full: `${CDN_URL}/images/cards-by-set/${card.set}/${card.number}.webp`,
    set: `/images/sets/LOGO_expansion_${card.set}_en_US.webp`,
  },
}))

export type Card = (typeof cards)[0]

export const cardsById = new Map(cards.map((card) => [card.id, card]))

export { rarities }
