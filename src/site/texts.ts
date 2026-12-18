import type { MessageKey } from '@/services/i18n'
import appEn from '@/locales/en.json'
import appEs from '@/locales/es.json'
import appFr from '@/locales/fr.json'
import appIt from '@/locales/it.json'
import appDe from '@/locales/de.json'
import appPt from '@/locales/pt.json'
import appJa from '@/locales/ja.json'
import appKo from '@/locales/ko.json'
import appZh from '@/locales/zh.json'
import {
  DEFAULT_LOCALE,
  formatText,
  languageTag,
  localePath,
  locales,
  LOCALES,
  type Locale,
  type Params,
} from '@/services/texts'
import en from '@/locales/site/en.json'
import es from '@/locales/site/es.json'
import fr from '@/locales/site/fr.json'
import it from '@/locales/site/it.json'
import de from '@/locales/site/de.json'
import pt from '@/locales/site/pt.json'
import ja from '@/locales/site/ja.json'
import ko from '@/locales/site/ko.json'
import zh from '@/locales/site/zh.json'

// The texts of the public pages, written in the HTML by Astro. They share those of the app for what
// both show (the header, the rarities…).

export type SiteTexts = typeof en

const SITE: Record<Locale, SiteTexts> = { en, es, fr, it, de, pt, ja, ko, zh }
const APP: Record<Locale, Record<MessageKey, string>> = {
  en: appEn,
  es: appEs,
  fr: appFr,
  it: appIt,
  de: appDe,
  pt: appPt,
  ja: appJa,
  ko: appKo,
  zh: appZh,
}

export const useTexts = (locale: Locale) => ({
  site: SITE[locale],
  app: (key: MessageKey, params?: Params) => formatText(locale, APP[locale][key], params),
})

// For getStaticPaths of the pages in src/pages/[...locale]: /help, /es/help, /fr/help
export const localizedPaths = () =>
  locales.map((locale) => ({
    params: { locale: locale === DEFAULT_LOCALE ? undefined : locale },
    props: { locale },
  }))

// The same page in every language, for the switcher
export const alternatesOf = (path: string) =>
  locales.map((locale) => ({
    locale,
    tag: languageTag(locale),
    name: LOCALES[locale],
    href: localePath(locale, path),
    hint: SITE[locale].hint,
  }))
