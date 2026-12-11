// Species reference for the Angels Knoll tree inventory (Carlberg Associates, May 2018).
//
// growth: years per inch of trunk diameter (DBH) for an irrigated urban tree in coastal Southern
//         California -- a working range, not a published constant. Used as age = DBH x factor.
// palm:   brown-trunk growth in ft/yr plus years before a trunk forms. Palms do not thicken with age,
//         so their age is read from trunk height instead.
// Facts are kept to what is well established; nothing here is site-measured except `onSite`.

const SURVEY_YEAR = 2018;
const THIS_YEAR = 2026;

const SPECIES = {
  'Tipuana tipu': {
    common: 'Tipu tree', family: 'Fabaceae (pea family)',
    origin: 'Bolivia, northern Argentina and southern Brazil', mature: '15–25 m tall, wider than tall',
    growth: [1.5, 2.5],
    facts: [
      'Fast-growing, broad, flat-topped shade tree with fine pinnate leaves; yellow-orange pea flowers in late spring.',
      'One of the most widely planted large shade trees in Los Angeles.',
      'Attacked by the tipu psyllid, an introduced sap-feeding insect that drips sticky honeydew.',
      'Strong surface roots lift paving when planted in tight spaces.',
    ],
  },
  'Ceiba speciosa': {
    common: 'Floss silk tree', family: 'Malvaceae (mallow family)',
    origin: 'Southern Brazil, Paraguay, Bolivia and northern Argentina', mature: '12–20 m tall',
    growth: [1.0, 2.0],
    facts: [
      'Green, bottle-shaped trunk studded with stout conical thorns; the trunk stores water.',
      'Large pink orchid-like flowers in autumn, often on bare branches.',
      'Pods split to release seeds wrapped in silky floss, historically used as stuffing.',
      'Grows very fast while young, so trunk diameter overstates age more than in most trees.',
    ],
    onSite: 'Floss silks are the largest-trunked group on the knoll (15–26 in in 2018).',
  },
  'Ficus microcarpa': {
    common: 'Indian laurel fig', family: 'Moraceae (fig family)',
    origin: 'Tropical and subtropical Asia to northern Australia', mature: '15–20 m tall, very wide',
    growth: [1.5, 2.5],
    facts: [
      'Dense evergreen canopy; one of the most common older street trees in Southern California.',
      'Aggressive surface roots are a leading cause of sidewalk damage in Los Angeles.',
      'Leaves curl from Cuban laurel thrips, a common pest.',
      'Its pollinating fig wasp is established in California, so birds spread viable seed and seedlings appear in cracks and walls.',
    ],
  },
  'Platanus x acerifolia': {
    common: 'London plane', family: 'Platanaceae (plane family)',
    origin: 'Garden hybrid of Oriental plane and American sycamore, first recorded in the 1600s', mature: '20–30 m tall',
    growth: [2.5, 3.5],
    facts: [
      'Bark flakes away in patches, leaving a camouflage of cream, olive and grey.',
      'Very tolerant of urban soil, heat and pollution, which is why cities plant it.',
      'Prone to anthracnose and powdery mildew in coastal California.',
      'A host of the polyphagous shot hole borer, an invasive beetle and fungus that is killing sycamores and planes across Los Angeles County.',
      'California sycamore (Platanus racemosa) is the native relative.',
    ],
  },
  'Ulmus parvifolia': {
    common: 'Chinese elm', family: 'Ulmaceae (elm family)',
    origin: 'China, Korea, Japan and Vietnam', mature: '12–18 m tall',
    growth: [2.0, 3.0],
    facts: [
      'Mottled, puzzle-piece bark that flakes in grey, orange and green.',
      'Flowers and seeds in late summer to autumn, unlike most elms.',
      'Highly resistant to Dutch elm disease.',
    ],
  },
  'Jacaranda mimosifolia': {
    common: 'Jacaranda', family: 'Bignoniaceae (trumpet-vine family)',
    origin: 'South-central South America (Argentina, Bolivia)', mature: '8–15 m tall',
    growth: [2.0, 3.0],
    facts: [
      'Blue-violet flowers in May and June: the bloom Los Angeles is known for.',
      'Fern-like bipinnate leaves; round, woody seed capsules.',
      'Dropped flowers leave a sticky carpet on paving.',
    ],
  },
  'Calodendrum capense': {
    common: 'Cape chestnut', family: 'Rutaceae (citrus family)',
    origin: 'Southern and eastern Africa', mature: '7–12 m tall here',
    growth: [3.0, 4.5],
    facts: [
      'Not a chestnut: a citrus relative with pale pink, orchid-like flowers in late spring and summer.',
      'Knobbly five-lobed seed capsules.',
      'Grows slowly to moderately; it can take years to bloom after planting.',
    ],
  },
  'Chionanthus retusus': {
    common: 'Chinese fringe tree', family: 'Oleaceae (olive family)',
    origin: 'China, Korea, Japan and Taiwan', mature: '6–9 m tall',
    growth: [3.5, 5.0],
    facts: [
      'Clouds of white, strap-petalled flowers in spring.',
      'A slow-growing small tree.',
    ],
  },
  'Chitalpa tashkentensis': {
    common: 'Chitalpa', family: 'Bignoniaceae (trumpet-vine family)',
    origin: 'Garden hybrid of southern catalpa and desert willow, bred in Tashkent, Uzbekistan', mature: '6–9 m tall',
    growth: [1.5, 2.5],
    facts: [
      'Pink to lavender trumpet flowers through summer.',
      'Inherits drought tolerance from its desert-willow parent.',
      'Fast-growing but often short-lived.',
    ],
  },
  'Ceratonia siliqua': {
    common: 'Carob', family: 'Fabaceae (pea family)',
    origin: 'Mediterranean basin', mature: '8–12 m tall',
    growth: [3.0, 5.0],
    facts: [
      'Evergreen; its long brown pods are the source of carob.',
      'Very drought-tolerant once established.',
      'Carob seeds were the original "carat", the unit for weighing gems.',
    ],
  },
  'Koelreuteria bipinnata': {
    common: 'Chinese flame tree', family: 'Sapindaceae (soapberry family)',
    origin: 'Southern and central China', mature: '8–12 m tall',
    growth: [2.0, 3.0],
    facts: [
      'Yellow flowers in late summer, then papery, lantern-shaped pink-to-salmon seed capsules.',
      'Self-seeds readily; seedlings are common under mature trees.',
    ],
  },
  'Handroanthus impetiginosus': {
    common: 'Pink trumpet tree', family: 'Bignoniaceae (trumpet-vine family)',
    origin: 'Mexico to northern Argentina', mature: '8–12 m tall',
    growth: [2.5, 3.5],
    facts: [
      'Masses of pink trumpet flowers in late winter, on bare branches.',
      'Formerly classified as Tabebuia.',
    ],
  },
  'Ligustrum lucidum': {
    common: 'Glossy privet', family: 'Oleaceae (olive family)',
    origin: 'China', mature: '6–10 m tall',
    growth: [2.0, 3.0],
    facts: [
      'Birds spread its dark berries widely; it is treated as an invasive weed in many warm-temperate regions.',
      'Its pollen is a common allergen.',
    ],
    onSite: 'The 2018 specimen was 6 ft tall with a 1 in trunk, the size of a volunteer seedling rather than a planted tree.',
  },
  'Syagrus romanzoffiana': {
    common: 'Queen palm', family: 'Arecaceae (palm family)',
    origin: 'Brazil, Paraguay, Uruguay and northern Argentina', mature: '12–15 m tall',
    palm: { ftPerYr: [1.0, 2.0], preTrunk: [3, 5] },
    facts: [
      'A feather palm with arching fronds and heavy clusters of orange fruit that birds and other wildlife eat.',
      'Fruit drop is messy, and it self-seeds.',
    ],
  },
  'Phoenix dactylifera': {
    common: 'Date palm', family: 'Arecaceae (palm family)',
    origin: 'Cultivated since antiquity in the Middle East and North Africa', mature: '15–25 m tall',
    palm: { ftPerYr: [0.5, 1.0], preTrunk: [4, 8] },
    facts: [
      'The palm that produces edible dates. Trees are male or female, so fruit needs both.',
      'Usually sold and moved as a mature, already-tall specimen, so trunk height says little about time on site.',
    ],
  },
  'Washingtonia robusta': {
    common: 'Mexican fan palm', family: 'Arecaceae (palm family)',
    origin: 'Northwestern Mexico (Baja California Sur, Sonora)', mature: '25–30 m tall',
    palm: { ftPerYr: [1.0, 2.0], preTrunk: [3, 5] },
    facts: [
      'The tall, thin-trunked palm of the Los Angeles skyline; most were planted in the early twentieth century.',
      'Self-seeds prolifically and invades streams and washes; the California Invasive Plant Council lists it as invasive.',
      'Its relative, the California fan palm (Washingtonia filifera), is the only palm native to California.',
    ],
    onSite: 'The small specimens (2 ft brown trunk) are probably volunteer seedlings from nearby mature fan palms.',
  },
  'Callistemon citrinus': {
    common: 'Lemon bottlebrush', family: 'Myrtaceae (myrtle family)',
    origin: 'Eastern Australia', mature: '2–4 m shrub or small tree',
    growth: [3.0, 5.0],
    facts: [
      'Red brush-like flower spikes much visited by hummingbirds and bees.',
      'Leaves smell of lemon when crushed, which gives it its name.',
      'Botanists now place it in Melaleuca, as Melaleuca citrina.',
    ],
    onSite: 'The bottlebrushes are multi-stemmed shrubs; their age estimate uses the combined stem diameter.',
  },
  'Fraxinus uhdei': {
    common: 'Shamel ash', family: 'Oleaceae (olive family)',
    origin: 'Mexico and Central America', mature: '15–25 m tall',
    growth: [1.5, 2.5],
    facts: [
      'A fast-growing, near-evergreen ash planted widely as a Los Angeles street and park tree from the mid-twentieth century.',
      'Its large surface roots crack paving, and many cities no longer plant it.',
      'Seeds readily from winged fruit and escapes into riparian areas.',
    ],
  },
  'Ficus carica': {
    common: 'Edible fig', family: 'Moraceae (fig family)',
    origin: 'Western Asia and the Mediterranean', mature: '3–9 m, often multi-stemmed',
    growth: [2.0, 3.0],
    facts: [
      'The fig of the fruit bowl, and one of the first fruit trees people domesticated.',
      'Deciduous, with large lobed leaves. Fruit eaten by birds, which spread the seed.',
      'Naturalises easily in Southern California, often as a volunteer in disturbed ground.',
    ],
  },
  "Parkinsonia x 'Desert Museum'": {
    common: "Desert Museum palo verde", family: 'Fabaceae (pea family)',
    origin: 'Hybrid selected at the Arizona-Sonora Desert Museum, Tucson', mature: '6–9 m tall',
    growth: [1.5, 2.5],
    facts: [
      'Green bark photosynthesises, so the tree can shed its tiny leaves in drought.',
      'Thornless, unlike its parent species. Bright yellow flowers in spring.',
      'A very low-water tree.',
    ],
  },

  // ---- Street trees around the knoll (StreetsLA inventory, data/street_trees.json) ----
  'Magnolia grandiflora': {
    common: 'Southern magnolia', family: 'Magnoliaceae (magnolia family)',
    origin: 'Southeastern United States', mature: '12–20 m tall in cultivation',
    growth: [2.5, 3.5],
    facts: [
      'Large, glossy evergreen leaves, often rusty-felted underneath.',
      'Big, fragrant, creamy-white flowers from late spring through summer.',
      'Magnolias belong to one of the oldest lineages of flowering plants, and their flowers are pollinated mainly by beetles.',
    ],
  },
  'Afrocarpus falcatus': {
    common: 'African fern pine', family: 'Podocarpaceae (podocarp family)',
    origin: 'Eastern and southern Africa', mature: '12–20 m tall here',
    growth: [2.5, 3.5],
    facts: [
      'A conifer with narrow, soft leaves; not a true pine.',
      'Long sold as Podocarpus gracilior; one of the commoner evergreen street trees in Los Angeles.',
      'Female trees carry small, fleshy, round seeds.',
    ],
  },
  'Cupaniopsis anacardioides': {
    common: 'Carrotwood', family: 'Sapindaceae (soapberry family)',
    origin: 'Eastern and northern Australia', mature: '8–12 m tall',
    growth: [2.0, 3.0],
    facts: [
      'Evergreen, with leathery, blunt leaflets; tolerates wind, salt and poor soil.',
      'Orange seed capsules open to show black seeds in a fleshy orange-red aril, which birds spread.',
      'Invasive in Florida, where it is a prohibited plant.',
    ],
  },
  'Lophostemon confertus': {
    common: 'Brisbane box', family: 'Myrtaceae (myrtle family)',
    origin: 'Eastern Australia (Queensland and New South Wales)', mature: '10–15 m tall here',
    growth: [2.0, 3.0],
    facts: [
      'An evergreen eucalyptus relative, formerly named Tristania conferta.',
      'Smooth, peeling, salmon-to-brown bark on the upper branches.',
      'Widely planted as a street tree in Australia and California for its tolerance of heat and drought.',
    ],
  },
  'Brachychiton populneus': {
    common: 'Kurrajong (bottle tree)', family: 'Malvaceae (mallow family)',
    origin: 'Eastern Australia', mature: '9–15 m tall',
    growth: [2.0, 3.0],
    facts: [
      'Glossy, poplar-like leaves on a stout trunk that stores water; very drought-tolerant.',
      'Small bell-shaped cream flowers, then woody, boat-shaped pods.',
      'The pods are lined with irritating hairs around the seeds.',
    ],
  },
  'Prunus caroliniana': {
    common: 'Carolina laurel cherry', family: 'Rosaceae (rose family)',
    origin: 'Southeastern United States', mature: '6–10 m tall',
    growth: [2.5, 3.5],
    facts: [
      'Evergreen; crushed leaves smell of bitter almond.',
      'Leaves and seeds contain cyanogenic compounds and are toxic to livestock.',
      'Small black fruit spread by birds; often grown as a clipped hedge.',
    ],
  },
  'Handroanthus heptaphyllus': {
    common: 'Pink trumpet tree', family: 'Bignoniaceae (trumpet-vine family)',
    origin: 'Brazil, Paraguay, Bolivia and northern Argentina', mature: '8–12 m tall here',
    growth: [2.5, 3.5],
    facts: [
      'Pink trumpet flowers in late winter, usually on bare branches.',
      'Formerly classified as Tabebuia heptaphylla (or T. avellanedae).',
      'Leaves are palmately compound, typically with five to seven leaflets.',
    ],
  },
  'Quercus virginiana': {
    common: 'Southern live oak', family: 'Fagaceae (beech family)',
    origin: 'Southeastern United States, from Virginia to Texas', mature: '12–20 m tall, much wider than tall',
    growth: [2.5, 3.5],
    facts: [
      'Nearly evergreen: old leaves drop in spring as the new ones come out.',
      'Its dense, strong wood framed early American warships, including USS Constitution.',
      'Not native to California, unlike the coast live oak.',
    ],
  },
  'Quercus agrifolia': {
    common: 'Coast live oak', family: 'Fagaceae (beech family)',
    origin: 'Coastal California and northern Baja California, including the Los Angeles Basin', mature: '10–20 m tall, wide-spreading',
    growth: [3.0, 4.0],
    facts: [
      'Evergreen, with cupped, spiny-edged leaves.',
      'Native oaks are protected trees under the City of Los Angeles Protected Tree ordinance.',
      'Acorns ripen in one year and were a staple food for the Tongva and other California peoples.',
    ],
  },
  'Olea europaea': {
    common: 'Olive', family: 'Oleaceae (olive family)',
    origin: 'Mediterranean basin', mature: '6–10 m tall',
    growth: [3.0, 5.0],
    facts: [
      'Brought to California by the Spanish missions in the late eighteenth century.',
      'Very long-lived and drought-tolerant.',
      'Its pollen is a strong allergen and its fruit stains paving, so fruitless cultivars are common in streets.',
    ],
  },
  'Pistacia chinensis': {
    common: 'Chinese pistache', family: 'Anacardiaceae (cashew family)',
    origin: 'China and Taiwan', mature: '9–12 m tall',
    growth: [2.5, 3.5],
    facts: [
      'One of the few trees that colours reliably orange and red in autumn in mild Southern California.',
      'A relative of the pistachio; trees are male or female, and females carry small red-to-blue fruit.',
      'Tolerates heat, drought and urban soils.',
    ],
  },
  'Pyrus calleryana': {
    common: 'Callery pear', family: 'Rosaceae (rose family)',
    origin: 'China and Vietnam (eastern Asia)', mature: '9–12 m tall',
    growth: [2.0, 3.0],
    facts: [
      'Masses of white flowers in early spring, with an unpleasant smell.',
      "Upright cultivars such as 'Bradford' have narrow branch angles and tend to split in storms.",
      'Has escaped and become invasive in much of the eastern United States.',
    ],
  },
  'Podocarpus macrophyllus': {
    common: 'Yew pine', family: 'Podocarpaceae (podocarp family)',
    origin: 'Southern Japan and southern China', mature: '8–12 m tall, often kept smaller',
    growth: [3.5, 5.0],
    facts: [
      'A conifer with long, strap-shaped leaves; often clipped as a hedge or screen.',
      'Female plants bear a seed on a fleshy, purple, edible-looking stalk.',
    ],
  },
  'Platanus racemosa': {
    common: 'California sycamore', family: 'Platanaceae (plane family)',
    origin: 'California and northern Baja California, along streams', mature: '15–25 m tall',
    growth: [2.0, 3.0],
    facts: [
      'A native streamside tree with patchy white, tan and grey bark and deeply lobed leaves.',
      'Protected (as western sycamore) under the City of Los Angeles Protected Tree ordinance.',
      'Like London plane, a host of the polyphagous shot hole borer and prone to anthracnose.',
    ],
  },
  'Prunus lyonii': {
    common: 'Catalina cherry', family: 'Rosaceae (rose family)',
    origin: 'California Channel Islands and Baja California', mature: '6–10 m tall',
    growth: [3.0, 4.0],
    facts: [
      'Evergreen and drought-tolerant; often treated as a subspecies of hollyleaf cherry (Prunus ilicifolia).',
      'Dark purple to black cherries with a large pit and thin flesh, eaten by birds.',
    ],
  },
  'Koelreuteria paniculata': {
    common: 'Goldenrain tree', family: 'Sapindaceae (soapberry family)',
    origin: 'China and Korea', mature: '8–12 m tall',
    growth: [2.0, 3.0],
    facts: [
      'Deciduous; sprays of yellow flowers in early summer.',
      'Papery, lantern-shaped seed pods that turn from green to brown.',
      'Self-seeds readily.',
    ],
  },
  'Robinia pseudoacacia': {
    common: 'Black locust', family: 'Fabaceae (pea family)',
    origin: 'Eastern and central United States', mature: '12–20 m tall',
    growth: [1.5, 2.5],
    facts: [
      'Hanging clusters of fragrant white flowers in spring; paired thorns at the leaf bases.',
      'Bark, leaves and seeds are toxic.',
      'Spreads by root suckers; its rot-resistant wood is a traditional fence-post timber.',
    ],
  },
  'Ginkgo biloba': {
    common: 'Ginkgo (maidenhair tree)', family: 'Ginkgoaceae (ginkgo family)',
    origin: 'China', mature: '15–25 m tall',
    growth: [3.0, 4.5],
    facts: [
      'The only living species of a lineage known from fossils well over 200 million years old.',
      'Fan-shaped leaves turn clear yellow in autumn.',
      'Trees are male or female; female seeds smell rancid when ripe, so male trees are usually planted.',
    ],
  },
  'Pyrus kawakamii': {
    common: 'Evergreen pear', family: 'Rosaceae (rose family)',
    origin: 'Taiwan and southern China', mature: '6–9 m tall',
    growth: [2.5, 3.5],
    facts: [
      'White flowers in winter and early spring; nearly evergreen in coastal Southern California.',
      'Susceptible to fire blight, a bacterial disease of pears.',
    ],
  },
};

// Loose match: the survey spells some names with line breaks or quotes, so compare on letters only.
const norm = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
function speciesInfo(botanical, common) {
  const k = norm(botanical);
  for (const [name, info] of Object.entries(SPECIES)) {
    const n = norm(name);
    if (k && (k === n || k.startsWith(n) || n.startsWith(k))) return { botanical: name, ...info };
  }
  return { common, facts: [] };
}

// Planting bracket from the aerial series, if the inventory carries one ("visible by 2002",
// "first visible 2011", ...). Returns latest possible planting year, or null.
function aerialBound(t) {
  const m = String(t.aerial_first_visible || '').match(/(19|20)\d{2}/);
  return m ? +m[0] : null;
}

function estimateAge(t, sp) {
  // The trunk was measured in the survey year: 2018 for the parcel survey, the inventory's own date
  // for street trees when it carries one.
  const measured = +(String(t.inventory_date || t.dbh_year || '').match(/(19|20)\d{2}/) || [SURVEY_YEAR])[0];
  const elapsed = THIS_YEAR - measured;
  let lo = null, hi = null, basis = '';

  if (sp.palm && typeof t.palm_brown_trunk_ft === 'number') {
    const [r0, r1] = sp.palm.ftPerYr, [p0, p1] = sp.palm.preTrunk;
    lo = t.palm_brown_trunk_ft / r1 + p0;
    hi = t.palm_brown_trunk_ft / r0 + p1;
    basis = `From ${t.palm_brown_trunk_ft} ft of brown trunk in ${measured} at ${r0}–${r1} ft a year, plus ${p0}–${p1} years before the trunk forms. Palms don't thicken with age.`;
    if (sp.botanical === 'Phoenix dactylifera') basis += ' Date palms are usually planted as mature specimens, so this is the palm\'s age, not its time on site.';
  } else if (sp.growth && typeof t.dbh_in === 'number' && t.dbh_in > 0) {
    const [g0, g1] = sp.growth;
    lo = t.dbh_in * g0; hi = t.dbh_in * g1;
    basis = `From a ${t.dbh_in} in trunk in ${measured} × ${g0}–${g1} years per inch (growth rate for this species in irrigated coastal Southern California).`;
  }

  if (lo == null) return { text: 'Not estimated', basis: 'No usable trunk measurement or growth rate for this species.' };

  lo += elapsed; hi += elapsed;
  const bound = aerialBound(t);
  if (bound) {
    const minAge = THIS_YEAR - bound;
    if (lo < minAge) lo = minAge;
    if (hi < minAge) hi = minAge + 3;
    basis += ` The aerial series shows it by ${bound}, so it is at least ${minAge} years on site.`;
  }
  basis += ` Includes the ${elapsed} years since the survey; assumes the tree is still standing.`;
  const r = v => Math.round(v);
  return { text: `≈ ${r(lo)}–${r(hi)} years`, basis };
}
