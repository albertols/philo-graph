import type { Lang } from './entity.ts'

/** The handful of interface strings the slice needs. Both candidates use the same table. */
export const UI = {
  en: {
    explorer: 'Explorer',
    backToExplorer: 'Back to the explorer',
    openPage: 'Open the page of',
    canvasMounts: 'Canvas mounts',
    language: 'Language',
  },
  es: {
    explorer: 'Explorador',
    backToExplorer: 'Volver al explorador',
    openPage: 'Abrir la página de',
    canvasMounts: 'Montajes del lienzo',
    language: 'Idioma',
  },
  fr: {
    explorer: 'Explorateur',
    backToExplorer: "Retour à l'explorateur",
    openPage: 'Ouvrir la page de',
    canvasMounts: 'Montages du canevas',
    language: 'Langue',
  },
} satisfies Record<Lang, Record<string, string>>
