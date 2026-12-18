#!/usr/bin/env node
// Adds the new avatars of Pokémon TCG Pocket, taken from Pokékalos' list of icons.
//
//   pnpm avatars                         the icons above the newest one we have
//   pnpm avatars 100800_MEGALUCARIO.png  then these ones too, from further down the page
//   pnpm avatars --dry-run               only tells what it would add
//
// The page lists the newest icons first: they are numbered from the bottom up, after the last
// avatar. scripts/avatars.json remembers the icon each number comes from.
//
// They are shown at 40 to 90 px, and the mails show them at 32 px: 128 px and 64 colours are
// enough, about 6 KB each. Needs ImageMagick and pngquant (brew install imagemagick pngquant).

import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PAGE = 'https://www.pokekalos.fr/jeux/mobile/pocket/articles-liste-des-icones-5861.html'
const SIZE = 128
const COLORS = 64

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const manifestPath = join(root, 'scripts/avatars.json')
const avatarsDir = join(root, 'public/images/avatars')
const settingsForm = join(root, 'src/components/forms/SettingsForm.vue')

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const extras = args.filter((arg) => !arg.startsWith('--'))

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const known = new Set(Object.values(manifest).filter(Boolean))
const lastNumber = Math.max(...Object.keys(manifest).map(Number))

const fetchOk = async (url) => {
  const response = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  if (!response.ok) throw new Error(`${response.status} on ${url}`)
  return response
}

// The icons of the page, newest first
const html = await (await fetchOk(PAGE)).text()
const urls = [
  ...new Set(
    [
      ...html.matchAll(
        /(?:data-src|src)="(https:\/\/www\.media\.pokekalos\.fr\/img\/jeux\/pocket\/[^"]+\.png)"/g,
      ),
    ].map(([, url]) => url),
  ),
]
if (urls.length === 0) throw new Error('No icon found: the page changed')

const newest = urls.findIndex((url) => known.has(basename(url)))
if (newest === -1) throw new Error('None of our avatars is on the page: check scripts/avatars.json')

const toAdd = urls.slice(0, newest).reverse()
for (const name of extras) {
  const url = urls.find((url) => basename(url) === name)
  if (!url) throw new Error(`${name} is not on the page`)
  if (known.has(name) || toAdd.includes(url)) throw new Error(`${name} is already an avatar`)
  toAdd.push(url)
}

if (toAdd.length === 0) {
  console.log(`Nothing new: ${String(lastNumber).padStart(3, '0')} is the newest icon of the page`)
  process.exit(0)
}

let number = lastNumber
for (const url of toAdd) {
  number++
  const id = String(number).padStart(3, '0')
  console.log(`${id} ← ${basename(url)}`)
  if (dryRun) continue

  const original = Buffer.from(await (await fetchOk(url)).arrayBuffer())
  const resized = execFileSync(
    'magick',
    ['png:-', '-resize', `${SIZE}x${SIZE}`, '-strip', 'png32:-'],
    {
      input: original,
    },
  )
  const output = join(avatarsDir, `${id}.png`)
  execFileSync(
    'pngquant',
    [String(COLORS), '--speed', '1', '--nofs', '--strip', '--force', '--output', output, '-'],
    { input: resized },
  )
  manifest[id] = basename(url)
}

if (!dryRun) {
  // By hand: JSON.stringify would put "100" and above before "001", as array indexes
  const entries = Object.keys(manifest)
    .sort()
    .map((key) => `  ${JSON.stringify(key)}: ${JSON.stringify(manifest[key])}`)
  writeFileSync(manifestPath, `{\n${entries.join(',\n')}\n}\n`)
  const vue = readFileSync(settingsForm, 'utf8')
  const updated = vue.replace(
    /const MAX_AVATAR_NUMBER = \d+/,
    `const MAX_AVATAR_NUMBER = ${number}`,
  )
  if (updated === vue) throw new Error('MAX_AVATAR_NUMBER not found in SettingsForm.vue')
  writeFileSync(settingsForm, updated)
  console.log(`${toAdd.length} avatars added, MAX_AVATAR_NUMBER = ${number}`)
}
