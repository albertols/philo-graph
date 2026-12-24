// Interface strings of the prototypes in the three languages of the platform.

import type { Lang } from "./data.ts";

const en = {
  nav: { explore: "Explore", timeline: "Timeline", schools: "Schools", tours: "Tours" },
  hero: {
    kicker: "An open map of philosophy",
    title: ["Every idea", "has a lineage."],
    lead: "Explore 2,500 years of philosophy as a living map: who taught whom, which ideas clash, and where a word was born.",
    search: "Search a thinker, an idea or a school",
    open: "Open the graph",
    tour: "Take a tour",
  },
  stats: { thinkers: "thinkers", schools: "schools", works: "works", relations: "relations" },
  statsNote: "Prototype data: Wikidata, Wikipedia, Wikimedia Commons",
  depths: {
    title: "Read at your level",
    lead: "Every thinker, idea and school is written three times.",
    items: [
      {
        name: "Intro",
        time: "2 minutes",
        who: "First contact",
        text: "Who or what, and why it matters. No jargon.",
      },
      {
        name: "Medium",
        time: "10 minutes",
        who: "Undergraduate",
        text: "The main claims, the key terms, the main critics.",
      },
      {
        name: "Deep",
        time: "40 minutes",
        who: "Master's and PhD",
        text: "The arguments in order, primary texts, open problems.",
      },
    ],
  },
  ways: {
    title: "Four ways in",
    items: [
      { name: "Network", text: "Follow influence from node to node." },
      { name: "Timeline", text: "See who could have read whom." },
      { name: "Schools", text: "Branches, schools and their members." },
      { name: "Tours", text: "A guided path, stop by stop." },
    ],
  },
  start: { title: "Start with a thinker" },
  trust: {
    title: "You can check everything",
    points: [
      "Every claim and every link in the graph cites its source.",
      "Texts drafted by AI carry a label until a person has reviewed them.",
      "Free to use and to reuse: open code, CC BY-SA content.",
    ],
  },
  panel: {
    wikipedia: "From Wikipedia",
    draft: "AI draft, not reviewed",
    notYet: "This text is not written yet. It arrives with the first content milestone.",
    influencedBy: "Influenced by",
    influenced: "Influenced",
    studentOf: "Student of",
    teacherOf: "Teacher of",
    schools: "Schools",
    members: "Members",
    works: "Notable works",
    resources: "Read more",
    unverified: "from Wikidata, not yet verified",
    image: "Image",
    noSelection: "Select a node to read about it.",
  },
  filters: {
    title: "Show",
    thinkers: "Thinkers",
    schools: "Schools",
    edges: "Relations",
    influence: "influenced",
    member: "member of",
    student: "student of",
  },
  eras: { ancient: "Ancient", early: "Early modern", c19: "19th century", c20: "20th century" },
  views: { network: "Network", timeline: "Timeline", schools: "Schools", tours: "Tours" },
  footer: "Code: Apache-2.0. Content: CC BY-SA 4.0. Images keep the licence of their source.",
};

type Strings = typeof en;

const es: Strings = {
  nav: { explore: "Explorar", timeline: "Cronología", schools: "Escuelas", tours: "Recorridos" },
  hero: {
    kicker: "Un mapa abierto de la filosofía",
    title: ["Toda idea", "tiene un linaje."],
    lead: "Explora 2.500 años de filosofía como un mapa vivo: quién enseñó a quién, qué ideas chocan y dónde nació una palabra.",
    search: "Busca un pensador, una idea o una escuela",
    open: "Abrir el grafo",
    tour: "Hacer un recorrido",
  },
  stats: { thinkers: "pensadores", schools: "escuelas", works: "obras", relations: "relaciones" },
  statsNote: "Datos de prototipo: Wikidata, Wikipedia, Wikimedia Commons",
  depths: {
    title: "Lee a tu nivel",
    lead: "Cada pensador, idea y escuela se escribe tres veces.",
    items: [
      {
        name: "Intro",
        time: "2 minutos",
        who: "Primer contacto",
        text: "Quién o qué, y por qué importa. Sin jerga.",
      },
      {
        name: "Medio",
        time: "10 minutos",
        who: "Grado",
        text: "Las tesis principales, los términos clave, los críticos.",
      },
      {
        name: "A fondo",
        time: "40 minutos",
        who: "Máster y doctorado",
        text: "Los argumentos en orden, textos primarios, problemas abiertos.",
      },
    ],
  },
  ways: {
    title: "Cuatro entradas",
    items: [
      { name: "Red", text: "Sigue la influencia de nodo en nodo." },
      { name: "Cronología", text: "Mira quién pudo leer a quién." },
      { name: "Escuelas", text: "Ramas, escuelas y sus miembros." },
      { name: "Recorridos", text: "Un camino guiado, parada a parada." },
    ],
  },
  start: { title: "Empieza por un pensador" },
  trust: {
    title: "Puedes comprobarlo todo",
    points: [
      "Cada afirmación y cada enlace del grafo cita su fuente.",
      "Los textos redactados por IA llevan una etiqueta hasta que una persona los revisa.",
      "Libre para usar y reutilizar: código abierto, contenido CC BY-SA.",
    ],
  },
  panel: {
    wikipedia: "De Wikipedia",
    draft: "Borrador de IA, sin revisar",
    notYet: "Este texto aún no está escrito. Llega con el primer hito de contenido.",
    influencedBy: "Influido por",
    influenced: "Influyó en",
    studentOf: "Alumno de",
    teacherOf: "Maestro de",
    schools: "Escuelas",
    members: "Miembros",
    works: "Obras destacadas",
    resources: "Leer más",
    unverified: "de Wikidata, aún sin verificar",
    image: "Imagen",
    noSelection: "Selecciona un nodo para leer sobre él.",
  },
  filters: {
    title: "Mostrar",
    thinkers: "Pensadores",
    schools: "Escuelas",
    edges: "Relaciones",
    influence: "influyó en",
    member: "miembro de",
    student: "alumno de",
  },
  eras: { ancient: "Antigua", early: "Moderna", c19: "Siglo XIX", c20: "Siglo XX" },
  views: { network: "Red", timeline: "Cronología", schools: "Escuelas", tours: "Recorridos" },
  footer: "Código: Apache-2.0. Contenido: CC BY-SA 4.0. Las imágenes conservan la licencia de su origen.",
};

const fr: Strings = {
  nav: { explore: "Explorer", timeline: "Chronologie", schools: "Écoles", tours: "Parcours" },
  hero: {
    kicker: "Une carte ouverte de la philosophie",
    title: ["Toute idée", "a une généalogie."],
    lead: "Explorez 2 500 ans de philosophie comme une carte vivante : qui a formé qui, quelles idées s'affrontent et où un mot est né.",
    search: "Cherchez un penseur, une idée ou une école",
    open: "Ouvrir le graphe",
    tour: "Suivre un parcours",
  },
  stats: { thinkers: "penseurs", schools: "écoles", works: "œuvres", relations: "relations" },
  statsNote: "Données de prototype : Wikidata, Wikipédia, Wikimedia Commons",
  depths: {
    title: "Lisez à votre niveau",
    lead: "Chaque penseur, idée et école est écrit trois fois.",
    items: [
      {
        name: "Intro",
        time: "2 minutes",
        who: "Premier contact",
        text: "Qui ou quoi, et pourquoi cela compte. Sans jargon.",
      },
      {
        name: "Moyen",
        time: "10 minutes",
        who: "Licence",
        text: "Les thèses principales, les termes clés, les critiques.",
      },
      {
        name: "Approfondi",
        time: "40 minutes",
        who: "Master et doctorat",
        text: "Les arguments dans l'ordre, textes primaires, problèmes ouverts.",
      },
    ],
  },
  ways: {
    title: "Quatre entrées",
    items: [
      { name: "Réseau", text: "Suivez l'influence de nœud en nœud." },
      { name: "Chronologie", text: "Voyez qui a pu lire qui." },
      { name: "Écoles", text: "Branches, écoles et leurs membres." },
      { name: "Parcours", text: "Un chemin guidé, étape par étape." },
    ],
  },
  start: { title: "Commencez par un penseur" },
  trust: {
    title: "Vous pouvez tout vérifier",
    points: [
      "Chaque affirmation et chaque lien du graphe cite sa source.",
      "Les textes rédigés par IA portent une étiquette tant qu'une personne ne les a pas relus.",
      "Libre d'usage et de réutilisation : code ouvert, contenu CC BY-SA.",
    ],
  },
  panel: {
    wikipedia: "D'après Wikipédia",
    draft: "Brouillon d'IA, non relu",
    notYet: "Ce texte n'est pas encore écrit. Il arrive avec le premier jalon de contenu.",
    influencedBy: "Influencé par",
    influenced: "A influencé",
    studentOf: "Élève de",
    teacherOf: "Maître de",
    schools: "Écoles",
    members: "Membres",
    works: "Œuvres majeures",
    resources: "Pour aller plus loin",
    unverified: "d'après Wikidata, pas encore vérifié",
    image: "Image",
    noSelection: "Sélectionnez un nœud pour lire à son sujet.",
  },
  filters: {
    title: "Afficher",
    thinkers: "Penseurs",
    schools: "Écoles",
    edges: "Relations",
    influence: "a influencé",
    member: "membre de",
    student: "élève de",
  },
  eras: { ancient: "Antiquité", early: "Époque moderne", c19: "XIXe siècle", c20: "XXe siècle" },
  views: { network: "Réseau", timeline: "Chronologie", schools: "Écoles", tours: "Parcours" },
  footer: "Code : Apache-2.0. Contenu : CC BY-SA 4.0. Les images gardent la licence de leur source.",
};

export const STRINGS: Record<Lang, Strings> = { en, es, fr };
export type { Strings };
