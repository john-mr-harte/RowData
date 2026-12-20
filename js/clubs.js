// Turns the many ways results spell a club into one name. Pure functions, unit tested.

// Spellings (lower case, no dots) that the general rules below cannot work out.
const ALIASES = {
  'ASR Nereus': ['nereus'],
  'Athlone BC': ['athlone'],
  'Bann RC': ['bann'],
  'Cardiff Met University': ['cardiff met'],
  'Carlow RC': ['carlow'],
  'Carrick RC': ['carrick'],
  'Castleconnell BC': ['castleconnel', 'castleconnell'],
  'Coleraine GS': ['cgs'],
  'Coláiste Iognáid': ['col iognaid'],
  'Commercial RC': ['commercial', 'crcc'],
  'Cork BC': ['cork'],
  DUBC: ['dublin university', 'dublin university boat club'],
  DULBC: ['dublin univ ladies'],
  'Enniskillen RBC': ['enniskillen', 'enniskillen royal bc', '8+ enniskillen royal bc'],
  'Hartpury University': ['hartpury univ & coll'],
  'Imperial College': ['imperial', 'imperial coll'],
  'Lee Valley': ['lvbc'],
  'Loughborough University': ['loughborough students'],
  'Methodist College': ['methodist', 'methody rc'],
  'Mortlake Anglian & Alpha BC': ['mortlake a &'],
  'Neptune RC': ['neptune', 'neptune rowing club'],
  'Old Collegians BC': ['ocbc'],
  'Portadown BC': ['portadown'],
  'Portora BC': ['portora'],
  "Queen's University Belfast": ["queen's", 'queens', 'queens bc', 'queens univ belfast', 'queens univ ladies', 'qubbc', 'qublbc', 'queens university belfast boat club'],
  Shandon: ['shandon bc'],
  'Shannon RC': ['shannon', 'shannon rowing club'],
  'Skibbereen RC': ['skibbereen'],
  'Sligo RC': ['sligo'],
  "St Joseph's RC": ['st josephs'],
  "St Michael's RC": ["st michael's", 'st michaels'],
  'St Andrews University': ['st andrews', 'university of saint andrews'],
  'Three Castles': ['threecastles'],
  'University College Cork': ['ucc rc', 'uccrc', 'university college cork rowing club'],
  UCD: ['ucd bc', 'ucdbc', 'ucdrc', 'ucd boat club', 'univ coll dublin ladies', 'university college dublin ladies bc', 'university college dublin rowing club'],
  UCL: ['univ coll lon bc'],
  'University of Aberdeen': ['university rowing aberdeen'],
  'University of Galway': ['ugbc', 'nuig', 'niug', 'nui galway bc', 'univ of galway', 'university of galway boat club'],
  'University of Limerick': ['ulrc', 'limerick univ', 'university of limerick rowing club'],
  UWE: ['univ of west of england'],
  'Belfast RC': ['belfast rowing club'],
};

const CANONICAL = new Map(Object.entries(ALIASES)
  .flatMap(([name, spellings]) => [name, ...spellings].map(spelling => [spelling.toLowerCase(), name])));

// At these events a bare place name ("Durham", "Reading") means the university, not the town's club.
const STUDENT_EVENTS = /^(BUCS|Henley)/;
const NOT_UNIVERSITIES = /^(UCL|UWE|LSE|King's College|Royal Holloway|Queen Mary|Arts |Canterbury CC)/;

function canonical(spelling, event) {
  // Crew letters and names after a club code: "UCDBC B", "QUBBC A-Harte", "Lee A".
  const name = spelling.replace(/^(QUBL?BC)\b.*$/, '$1').replace(/\s+[A-H]$/, '').trim();
  if (!name) return null;
  const known = CANONICAL.get(name.toLowerCase());
  if (known) return known;

  const university = name.match(/^Univ(?:ersity)? of (.+)$/)?.[1]
    || name.match(/^(.+?) Univ(?:ersity)?(?: (?:BC|RC|Women's BC))?$/)?.[1]
    || (STUDENT_EVENTS.test(event) && !NOT_UNIVERSITIES.test(name) ? name : null);
  if (university) return CANONICAL.get(`${university} university`.toLowerCase()) || `${university} University`;
  return name[0].toUpperCase() + name.slice(1);
}

/** The clubs in a results entry: "ULRC / Shandon A" gives two, "Lee, Sheehan, M (A)" gives one. */
export function clubNames(entry, event = '') {
  const names = String(entry)
    .replace(/\([^)]*\)/g, '')
    .replace(/’/g, "'")
    .replace(/\./g, '')
    .split('/')
    .map(part => canonical(part.split(',')[0].replace(/\s+/g, ' ').trim(), event));
  return [...new Set(names.filter(Boolean))];
}
