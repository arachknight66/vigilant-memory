/**
 * Rule-based English morphological lemmatizer with irregular verb/noun lookup (ADR-010).
 */

const IRREGULAR_VERBS: Record<string, string> = {
  am: 'be',
  are: 'be',
  is: 'be',
  was: 'be',
  were: 'be',
  been: 'be',
  being: 'be',
  had: 'have',
  has: 'have',
  having: 'have',
  did: 'do',
  does: 'do',
  done: 'do',
  went: 'go',
  goes: 'go',
  gone: 'go',
  ran: 'run',
  running: 'run',
  runs: 'run',
  came: 'come',
  comes: 'come',
  coming: 'come',
  said: 'say',
  says: 'say',
  spoke: 'speak',
  spoken: 'speak',
  wrote: 'write',
  written: 'write',
  thought: 'think',
  saw: 'see',
  seen: 'see',
  made: 'make',
  took: 'take',
  taken: 'take',
  knew: 'know',
  known: 'know',
  gave: 'give',
  given: 'give',
  found: 'find',
  told: 'tell',
  became: 'become',
  shown: 'show',
  left: 'leave',
  felt: 'feel',
  put: 'put',
  brought: 'bring',
  began: 'begin',
  begun: 'begin',
  kept: 'keep',
  held: 'hold',
  heard: 'hear',
  let: 'let',
  meant: 'mean',
  set: 'set',
  met: 'meet',
  paid: 'pay',
  sat: 'sit',
  read: 'read',
  lost: 'lose',
  sent: 'send',
  built: 'build',
  understood: 'understand',
  drawn: 'draw',
  drew: 'draw',
  broken: 'break',
  broke: 'break',
  spent: 'spend',
  cut: 'cut',
  rise: 'rise',
  rose: 'rise',
  risen: 'rise',
  drove: 'drive',
  driven: 'drive',
  bought: 'buy',
  wore: 'wear',
  worn: 'wear',
  chosen: 'choose',
  chose: 'choose',
  fell: 'fall',
  fallen: 'fall',
};

const IRREGULAR_NOUNS: Record<string, string> = {
  children: 'child',
  men: 'man',
  women: 'woman',
  people: 'person',
  mice: 'mouse',
  geese: 'goose',
  teeth: 'tooth',
  feet: 'foot',
  oxen: 'ox',
  phenomena: 'phenomenon',
  criteria: 'criterion',
  data: 'datum',
  analyses: 'analysis',
  theses: 'thesis',
  crises: 'crisis',
  hypotheses: 'hypothesis',
  diagnoses: 'diagnosis',
  matrices: 'matrix',
  indices: 'index',
  appendices: 'appendix',
  cacti: 'cactus',
  fungi: 'fungus',
  nuclei: 'nucleus',
  syllabi: 'syllabus',
  vertebrae: 'vertebra',
  foci: 'focus',
  radii: 'radius',
  cherubim: 'cherub',
  better: 'good',
  best: 'good',
  worse: 'bad',
  worst: 'bad',
};

export function lemmatize(word: string): string {
  const cleaned = word.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
  if (cleaned.length <= 2) return cleaned;

  // 1. Direct irregular check
  if (IRREGULAR_VERBS[cleaned]) return IRREGULAR_VERBS[cleaned];
  if (IRREGULAR_NOUNS[cleaned]) return IRREGULAR_NOUNS[cleaned];

  // 2. Suffix rule reductions
  // Plurals ending in -ies -> -y (philosophies -> philosophy, cities -> city)
  if (cleaned.endsWith('ies') && cleaned.length > 4) {
    return `${cleaned.slice(0, -3)}y`;
  }

  // Plurals ending in -ves -> -f or -fe (wolves -> wolf, knives -> knife)
  if (cleaned.endsWith('ves') && cleaned.length > 4) {
    if (['knives', 'wives', 'lives'].includes(cleaned)) {
      return `${cleaned.slice(0, -3)}fe`;
    }
    return `${cleaned.slice(0, -3)}f`;
  }

  // -ied -> -y (studied -> study, cried -> cry)
  if (cleaned.endsWith('ied') && cleaned.length > 4) {
    return `${cleaned.slice(0, -3)}y`;
  }

  // -ing (running -> run, reading -> read, making -> make)
  if (cleaned.endsWith('ing') && cleaned.length > 5) {
    const stem = cleaned.slice(0, -3);
    // Double consonant check: running -> run, stopping -> stop
    if (
      stem.length >= 3 &&
      stem[stem.length - 1] === stem[stem.length - 2] &&
      !['ll', 'ss', 'ff', 'zz'].includes(stem.slice(-2))
    ) {
      return stem.slice(0, -1);
    }
    return stem;
  }

  // -ed (stopped -> stop, walked -> walk, loved -> love)
  if (cleaned.endsWith('ed') && cleaned.length > 4) {
    const stem = cleaned.slice(0, -2);
    if (
      stem.length >= 3 &&
      stem[stem.length - 1] === stem[stem.length - 2] &&
      !['ll', 'ss', 'ff', 'zz'].includes(stem.slice(-2))
    ) {
      return stem.slice(0, -1);
    }
    if (stem.endsWith('i')) {
      return `${stem.slice(0, -1)}y`;
    }
    return stem;
  }

  // -er / -est comparatives (happier -> happy, faster -> fast)
  if (cleaned.endsWith('ier') && cleaned.length > 4) {
    return `${cleaned.slice(0, -3)}y`;
  }
  if (cleaned.endsWith('iest') && cleaned.length > 5) {
    return `${cleaned.slice(0, -4)}y`;
  }

  // -es plurals (boxes -> box, watches -> watch, buses -> bus)
  if (cleaned.endsWith('es') && cleaned.length > 3) {
    if (/(?:s|sh|ch|x|z)es$/.test(cleaned)) {
      return cleaned.slice(0, -2);
    }
    return cleaned.slice(0, -1);
  }

  // Regular -s plural (cats -> cat)
  if (cleaned.endsWith('s') && !cleaned.endsWith('ss') && cleaned.length > 3) {
    return cleaned.slice(0, -1);
  }

  return cleaned;
}
