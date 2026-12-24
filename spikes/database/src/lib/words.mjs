// Real word lists with inflected and accented forms, used to build the synthetic summaries.
// Each family is a whitespace separated list of surface forms; the first form is the lemma.

const fam = (s) =>
  s
    .trim()
    .split('\n')
    .map((l) => l.trim().split(/\s+/))
    .filter((f) => f.length && f[0])

export const EN = {
  stop: 'the of and in to a is that as by with for on it this from which its an are was be or not between through against within into their his her has have also but how what each all both more only such than when where while'.split(' '),
  families: fam(`
    ethics ethical ethically
    knowledge
    knowing knows known knower
    virtue virtues virtuous
    reason reasons reasoning
    truth truths
    being beings
    argument arguments
    theory theories theoretical
    concept concepts conceptual
    philosophy philosophies philosophical philosopher philosophers
    category categories categorical
    hypothesis hypotheses
    phenomenon phenomena
    mind minds
    body bodies
    soul souls
    freedom freedoms
    justice
    law laws
    nature natures natural
    substance substances substantial
    essence essences essential
    existence existential exists
    experience experiences
    perception perceptions perceived
    idea ideas
    principle principles
    cause causes causal causality
    language languages linguistic
    meaning meanings meaningful
    logic logical logically
    proposition propositions
    judgment judgments
    belief beliefs believes
    doubt doubts doubting
    certainty certainties
    volition volitions
    desire desires
    pleasure pleasures
    pain pains
    happiness
    duty duties
    obligation obligations
    right rights
    power powers powerful
    state states
    society societies social
    individual individuals
    community communities
    history histories historical
    progress progressive
    science sciences scientific
    method methods methodical
    system systems systematic
    dialectic dialectics dialectical
    contradiction contradictions
    synthesis syntheses
    critique critiques critical criticism
    metaphysics metaphysical
    ontology ontologies ontological
    epistemology epistemological
    aesthetics aesthetic
    beauty beautiful
    art arts artistic
    religion religions religious
    god gods divine
    faith faiths
    death deaths
    life lives
    time times temporal
    space spaces spatial
    world worlds worldly
    object objects objective
    subject subjects subjective
    consciousness conscious
    intuition intuitions intuitive
    sensation sensations
    imagination imaginations imaginative
    memory memories
    identity identities
    difference differences different
    relation relations relational
    property properties
    universal universals
    particular particulars
    necessity necessities necessary
    possibility possibilities possible
    contingency contingencies contingent
    action actions
    intention intentions intentional
    responsibility responsibilities responsible
    good goods goodness
    evil evils
    value values
    norm norms normative
    tradition traditions traditional
    school schools
    doctrine doctrines
    thesis theses
    text texts textual
    interpretation interpretations interpretive
    dialogue dialogues
    treatise treatises
    skepticism skeptic skeptics skeptical
    empiricism empiricist empiricists empirical
    rationalism rationalist rationalists
    idealism idealist idealists
    materialism materialist materialists
    existentialism existentialist existentialists
    pragmatism pragmatist pragmatists pragmatic
    stoicism stoic stoics
    utilitarianism utilitarian utilitarians
    phenomenology phenomenological
    hermeneutics hermeneutic
    nihilism nihilist nihilistic
    paradox paradoxes paradoxical
    dilemma dilemmas
    analogy analogies
  `),
  tests: {
    plural: [
      ['virtue', 'virtues'], ['argument', 'arguments'], ['concept', 'concepts'], ['theory', 'theories'],
      ['category', 'categories'], ['philosophy', 'philosophies'], ['belief', 'beliefs'], ['duty', 'duties'],
      ['identity', 'identities'], ['paradox', 'paradoxes'],
    ],
    irregular: [['hypothesis', 'hypotheses'], ['phenomenon', 'phenomena'], ['thesis', 'theses'], ['synthesis', 'syntheses'], ['life', 'lives']],
    derivation: [['ethics', 'ethical'], ['knowledge', 'knowing'], ['logic', 'logical'], ['skepticism', 'skeptical']],
    accent: [],
  },
}

export const ES = {
  stop: 'el la los las de del y en que a un una es se por con para como su sus al lo más no entre sobre desde hasta pero también este esta cada sin o son fue hay todo toda cuando donde'.split(' '),
  families: fam(`
    ética éticas ético éticos
    conocimiento conocimientos
    conocer conoce conocen conocido
    filosofía filosofías filosófico filosófica filósofo filósofos
    virtud virtudes virtuoso
    razón razones racional racionales
    verdad verdades verdadero verdadera
    ser seres
    libertad libertades libre libres
    concepto conceptos conceptual
    juicio juicios
    luz luces
    raíz raíces
    argumento argumentos
    teoría teorías teórico teórica
    categoría categorías categórico
    hipótesis hipotético
    fenómeno fenómenos
    mente mentes mental
    cuerpo cuerpos corporal
    alma almas
    justicia justo justa justos
    ley leyes legal
    naturaleza naturalezas natural naturales
    sustancia sustancias sustancial
    esencia esencias esencial
    existencia existencias existencial existir existe
    experiencia experiencias
    percepción percepciones percibir
    idea ideas
    principio principios
    causa causas causal causalidad
    lenguaje lenguajes lingüístico lingüística
    significado significados
    lógica lógicas lógico lógicos
    proposición proposiciones
    creencia creencias creer
    duda dudas dudar
    certeza certezas cierto cierta
    voluntad voluntades voluntario
    deseo deseos
    placer placeres
    dolor dolores
    felicidad feliz felices
    deber deberes
    obligación obligaciones
    derecho derechos
    poder poderes poderoso
    estado estados
    sociedad sociedades social sociales
    individuo individuos individual
    comunidad comunidades
    historia historias histórico histórica
    progreso progresos
    ciencia ciencias científico científica
    método métodos metódico
    sistema sistemas sistemático
    dialéctica dialéctico dialécticos
    contradicción contradicciones
    síntesis sintético
    crítica críticas crítico críticos
    metafísica metafísico metafísicos
    ontología ontologías ontológico
    epistemología epistemológico
    estética estético estéticos
    belleza bello bella
    arte artes artístico
    religión religiones religioso
    dios dioses divino
    fe
    muerte muertes mortal
    vida vidas vital
    tiempo tiempos temporal
    espacio espacios espacial
    mundo mundos mundano
    objeto objetos objetivo
    sujeto sujetos subjetivo
    conciencia conciencias consciente
    intuición intuiciones intuitivo
    sensación sensaciones
    imaginación imaginaciones
    memoria memorias
    identidad identidades
    diferencia diferencias diferente
    relación relaciones
    propiedad propiedades
    universal universales
    particular particulares
    necesidad necesidades necesario
    posibilidad posibilidades posible
    contingencia contingente
    acción acciones
    intención intenciones intencional
    responsabilidad responsabilidades responsable
    bien bienes bondad
    mal males maldad
    valor valores
    norma normas normativo
    tradición tradiciones tradicional
    escuela escuelas
    doctrina doctrinas
    tesis
    texto textos textual
    interpretación interpretaciones
    diálogo diálogos
    tratado tratados
    escepticismo escéptico escépticos
    empirismo empirista empiristas empírico
    racionalismo racionalista racionalistas
    idealismo idealista idealistas
    materialismo materialista materialistas
    existencialismo existencialista existencialistas
    pragmatismo pragmatista pragmático
    estoicismo estoico estoicos
    utilitarismo utilitarista utilitaristas
    fenomenología fenomenológico
    hermenéutica hermenéutico
    nihilismo nihilista
    paradoja paradojas paradójico
    dilema dilemas
    analogía analogías
    pensamiento pensamientos pensar piensa
    circunstancia circunstancias
  `),
  tests: {
    plural: [
      ['conocimiento', 'conocimientos'], ['ética', 'éticas'], ['concepto', 'conceptos'], ['filosofía', 'filosofías'],
      ['virtud', 'virtudes'], ['verdad', 'verdades'], ['libertad', 'libertades'], ['ser', 'seres'],
      ['juicio', 'juicios'], ['ley', 'leyes'],
    ],
    irregular: [['razón', 'razones'], ['luz', 'luces'], ['raíz', 'raíces'], ['percepción', 'percepciones'], ['religión', 'religiones']],
    derivation: [['ética', 'ético'], ['lógica', 'lógico'], ['crítica', 'críticos'], ['filosofía', 'filosófico']],
    accent: [['etica', 'ética'], ['filosofia', 'filosofía'], ['razon', 'razón'], ['critica', 'crítica'], ['logica', 'lógica'], ['metodo', 'método']],
  },
}

export const FR = {
  stop: 'le la les de des du et en que à un une est se par avec pour comme son sa ses au aux ce cette plus ne pas entre sur dans depuis mais aussi chaque sans ou sont fut tout toute quand où'.split(' '),
  families: fam(`
    éthique éthiques
    connaissance connaissances
    connaître connaît connu connue
    philosophie philosophies philosophique philosophiques philosophe philosophes
    vertu vertus vertueux
    raison raisons rationnel rationnelle
    vérité vérités vrai vraie
    être êtres
    liberté libertés libre libres
    concept concepts conceptuel
    jugement jugements
    général généraux générale générales
    moral moraux morale morales
    argument arguments
    théorie théories théorique
    catégorie catégories catégorique
    hypothèse hypothèses hypothétique
    phénomène phénomènes
    esprit esprits
    corps corporel
    âme âmes
    justice juste justes
    loi lois légal
    nature natures naturel naturelle
    substance substances substantiel
    essence essences essentiel
    existence existences existentiel exister existe
    expérience expériences
    perception perceptions percevoir
    idée idées
    principe principes
    cause causes causal causalité
    langage langages linguistique
    signification significations
    logique logiques
    proposition propositions
    croyance croyances croire
    doute doutes douter
    certitude certitudes certain certaine
    volonté volontés volontaire
    désir désirs
    plaisir plaisirs
    douleur douleurs
    bonheur heureux heureuse
    devoir devoirs
    obligation obligations
    droit droits
    pouvoir pouvoirs
    état états
    société sociétés social sociale sociaux
    individu individus individuel
    communauté communautés
    histoire histoires historique
    progrès
    science sciences scientifique scientifiques
    méthode méthodes méthodique
    système systèmes systématique
    dialectique dialectiques
    contradiction contradictions
    synthèse synthèses synthétique
    critique critiques
    métaphysique métaphysiques
    ontologie ontologies ontologique
    épistémologie épistémologique
    esthétique esthétiques
    beauté beautés beau belle
    art arts artistique
    religion religions religieux religieuse
    dieu dieux divin
    foi
    mort morts mortel
    vie vies vital
    temps temporel
    espace espaces spatial
    monde mondes mondain
    objet objets objectif
    sujet sujets subjectif
    conscience consciences conscient
    intuition intuitions intuitif
    sensation sensations
    imagination imaginations
    mémoire mémoires
    identité identités
    différence différences différent
    relation relations
    propriété propriétés
    universel universels universelle
    particulier particuliers particulière
    nécessité nécessités nécessaire
    possibilité possibilités possible
    contingence contingent
    action actions
    intention intentions intentionnel
    responsabilité responsabilités responsable
    bien biens bonté
    mal maux
    valeur valeurs
    norme normes normatif
    tradition traditions traditionnel
    école écoles
    doctrine doctrines
    thèse thèses
    texte textes textuel
    interprétation interprétations
    dialogue dialogues
    traité traités
    scepticisme sceptique sceptiques
    empirisme empiriste empiristes empirique
    rationalisme rationaliste rationalistes
    idéalisme idéaliste idéalistes
    matérialisme matérialiste matérialistes
    existentialisme existentialiste existentialistes
    pragmatisme pragmatiste pragmatique
    stoïcisme stoïcien stoïciens
    utilitarisme utilitariste utilitaristes
    phénoménologie phénoménologique
    herméneutique herméneutiques
    nihilisme nihiliste
    paradoxe paradoxes paradoxal
    dilemme dilemmes
    analogie analogies
    pensée pensées penser pense
  `),
  tests: {
    plural: [
      ['connaissance', 'connaissances'], ['éthique', 'éthiques'], ['vertu', 'vertus'], ['raison', 'raisons'],
      ['philosophie', 'philosophies'], ['concept', 'concepts'], ['vérité', 'vérités'], ['liberté', 'libertés'],
      ['idée', 'idées'], ['principe', 'principes'],
    ],
    irregular: [['général', 'généraux'], ['moral', 'moraux'], ['mal', 'maux'], ['dieu', 'dieux']],
    derivation: [['philosophie', 'philosophique'], ['théorie', 'théorique'], ['nature', 'naturel']],
    accent: [['ethique', 'éthique'], ['verite', 'vérité'], ['liberte', 'liberté'], ['idee', 'idée'], ['etre', 'être'], ['methode', 'méthode']],
  },
}

export const LANGS = { en: EN, es: ES, fr: FR }

// Real thinkers for the typo test. These become hub nodes.
export const REAL_THINKERS = [
  ['Friedrich Nietzsche', 1844], ['Søren Kierkegaard', 1813], ['Ludwig Wittgenstein', 1889], ['Arthur Schopenhauer', 1788],
  ['José Ortega y Gasset', 1883], ['Immanuel Kant', 1724], ['Georg Wilhelm Friedrich Hegel', 1770], ['René Descartes', 1596],
  ['Baruch Spinoza', 1632], ['Gottfried Wilhelm Leibniz', 1646], ['David Hume', 1711], ['John Locke', 1632],
  ['Jean-Jacques Rousseau', 1712], ['Simone de Beauvoir', 1908], ['Jean-Paul Sartre', 1905], ['Martin Heidegger', 1889],
  ['Edmund Husserl', 1859], ['Hannah Arendt', 1906], ['Michel Foucault', 1926], ['Jacques Derrida', 1930],
  ['María Zambrano', 1904], ['Miguel de Unamuno', 1864], ['Plato', -428], ['Aristotle', -384],
  ['Socrates', -470], ['Epicurus', -341], ['Seneca', -4], ['Marcus Aurelius', 121],
  ['Augustine of Hippo', 354], ['Thomas Aquinas', 1225], ['Averroes', 1126], ['Maimonides', 1138],
  ['Confucius', -551], ['Laozi', -571], ['Nagarjuna', 150], ['Karl Marx', 1818],
  ['John Stuart Mill', 1806], ['Bertrand Russell', 1872], ['Gottlob Frege', 1848], ['Simone Weil', 1909],
  ['Maurice Merleau-Ponty', 1908], ['Emmanuel Levinas', 1906], ['Henri Bergson', 1859], ['Blaise Pascal', 1623],
  ['Michel de Montaigne', 1533], ['Voltaire', 1694], ['Denis Diderot', 1713], ['Thomas Hobbes', 1588],
  ['Niccolò Machiavelli', 1469], ['Francisco Suárez', 1548], ['Charles Darwin', 1809], ['Sigmund Freud', 1856],
  ['Noam Chomsky', 1928], ['Heraclitus', -535], ['Parmenides', -515], ['Pythagoras', -570],
  ['Giambattista Vico', 1668], ['Benedetto Croce', 1866], ['Xavier Zubiri', 1898], ['Gilles Deleuze', 1925],
]

export const GIVEN_NAMES = `Adela Adrián Agnès Albert Alejandro Amélie Anselm André Antonia Bernard Beatriz Camille Carlos Catalina Cécile
  Clément Diego Dolores Edith Elías Émile Ernesto Esteban Étienne Eugenia Fabián Félix Fernanda Gaspar Geneviève Gonzalo Günther
  Hélène Hugo Ignacio Inés Isidro Jacinto Jérôme Joaquín Jürgen Julia Léon Leonor Lucía Lucien Marcel Margarita Mateo Mathilde
  Nicolás Noémie Octavio Odile Pascual Paulina Rafael Raquel Rémy Rosalía Salvador Sébastien Teodoro Thérèse Tomás Úrsula Valentín
  Verónica Víctor Wilhelm Yolanda Zoé Anders Birgit Casimir Dagmar Eberhard Frieda Gustav Henrik Ingrid Johann Katarina Lorenz`.split(/\s+/)

export const CITIES = `Athens Alexandria Córdoba Paris Vienna Frankfurt Königsberg Edinburgh Salamanca Toledo Bologna Padua Oxford Cambridge
  Heidelberg Jena Marburg Göttingen Leuven Prague Kraków Lisbon Coimbra Madrid Barcelona Geneva Zürich Baghdad Kyoto Nalanda`.split(/\s+/)

export const LABEL_ADJ = `Transcendental Radical Categorical Absolute Critical Dialectical Practical Pure Moral Natural Rational
  Empirical Formal Material Hypothetical Negative Positive Objective Subjective Universal Particular Necessary Contingent
  Phenomenal Noumenal Analytic Synthetic Existential Historical Linguistic Logical Metaphysical Ontological Political Social
  Aesthetic Sceptical Pragmatic Structural Genealogical Hermeneutic Immanent Reflective Speculative Primordial Authentic
  Eternal Finite Infinite Common Sovereign Tragic Sublime Vital Perpetual`.split(/\s+/)

export const LABEL_NOUN = `Idealism Realism Doubt Imperative Reason Judgment Will Spirit Substance Monad Duty Virtue Justice Freedom
  Knowledge Truth Being Becoming Nothingness Essence Existence Experience Perception Intuition Understanding Causality Necessity
  Possibility Identity Difference Negation Synthesis Dialectic Contract Sovereignty Alienation Recognition Authenticity Anxiety
  Absurdity Consciousness Intentionality Language Meaning Reference Paradox Dilemma Argument Method Critique Genealogy Power
  Discourse Ethics Aesthetics Metaphysics Ontology Epistemology Logic Mind Body Soul Nature Culture History Progress Time
  Space Infinity Sublime Beauty Good Evil Happiness Pleasure Suffering Death Faith Scepticism Empiricism Rationalism`.split(/\s+/)

export const EDGE_TYPES = [
  ['influenced', 0.22], ['criticised', 0.1], ['student_of', 0.06], ['member_of', 0.1], ['authored', 0.12],
  ['developed', 0.1], ['responds_to', 0.08], ['about', 0.1], ['contemporary_of', 0.06], ['opposes', 0.06],
]

export const NODE_TYPES = [
  ['thinker', 0.3], ['concept', 0.45], ['work', 0.2], ['school', 0.05],
]

// Shared text normalisation: lower case, strip combining marks, map a few letters NFD does not decompose.
const EXTRA = { ø: 'o', Ø: 'O', ł: 'l', Ł: 'L', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe' }
export function normalize(s) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[øØłŁđßæœ]/g, (c) => EXTRA[c])
    .toLowerCase()
}
export function tokenize(s) {
  return s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []
}
