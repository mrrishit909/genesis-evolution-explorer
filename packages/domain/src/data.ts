// Curated reference data: a backbone of the tree of life from the earliest life to a living bird, the Big Five mass extinctions and
// the geological time scale. Every entry names its source. Ages are millions of years ago (Ma) and dating stays a RANGE
// [youngest, oldest] because the evidence is a range. This is a teaching-scale summary of standard references, not a phylogeny
// inferred here; where the literature disagrees the range is wide on purpose.

export type Range = [number, number]; // [youngest Ma, oldest Ma]

export interface Source { key: string; citation: string }
export const SOURCES: Source[] = [
  { key: "ics2023", citation: "Cohen, Finney, Gibbard & Fan, ICS International Chronostratigraphic Chart v2023/09 (stratigraphy.org)" },
  { key: "moody2024", citation: "Moody et al. 2024, The nature of the last universal common ancestor, Nature Ecology & Evolution 8:1654" },
  { key: "vankranendonk2008", citation: "Van Kranendonk et al. 2008, Geological setting of Earth's oldest fossils in the ca. 3.5 Ga Dresser Formation, Precambrian Research 167:93" },
  { key: "miao2019", citation: "Miao et al. 2019, 1.63-billion-year-old multicellular eukaryotes from the Chuanlinggou Formation, Precambrian Research 321:172" },
  { key: "gibson2018", citation: "Gibson et al. 2018, Precise age of Bangiomorpha pubescens dates the origin of eukaryotic photosynthesis, Geology 46:135" },
  { key: "loron2019", citation: "Loron et al. 2019, Early fungi from the Proterozoic era in Arctic Canada, Nature 570:232" },
  { key: "morris2018", citation: "Morris et al. 2018, The timescale of early land plant evolution, PNAS 115:E2274" },
  { key: "friis2011", citation: "Friis, Crane & Pedersen 2011, Early Flowers and Angiosperm Evolution, Cambridge University Press" },
  { key: "bobrovskiy2018", citation: "Bobrovskiy et al. 2018, Ancient steroids establish the Ediacaran fossil Dickinsonia as one of the earliest animals, Science 361:1246" },
  { key: "erwin2011", citation: "Erwin et al. 2011, The Cambrian conundrum: early divergence and later ecological success in the early history of animals, Science 334:1091" },
  { key: "paterson2019", citation: "Paterson, Edgecombe & Lee 2019, Trilobite evolutionary rates constrain the duration of the Cambrian explosion, PNAS 116:4394" },
  { key: "fortey2004", citation: "Fortey 2004, The lifestyles of the trilobites, American Scientist 92:446" },
  { key: "landman2014", citation: "Landman et al. 2014, Ammonite extinction and nautilid survival at the end of the Cretaceous, Geology 42:707" },
  { key: "becker2012", citation: "Becker, Gradstein & Hammer 2012, The Devonian Period (ammonoid origin), in The Geologic Time Scale 2012, Elsevier" },
  { key: "shu1999", citation: "Shu et al. 1999, Lower Cambrian vertebrates from south China, Nature 402:42" },
  { key: "donoghue2000", citation: "Donoghue, Forey & Aldridge 2000, Conodont affinity and chordate phylogeny, Biological Reviews 75:191" },
  { key: "andreev2022", citation: "Andreev et al. 2022, The oldest gnathostome teeth, Nature 609:964" },
  { key: "young2010", citation: "Young 2010, Placoderms (armored fish): dominant vertebrates of the Devonian Period, Annual Review of Earth and Planetary Sciences 38:523" },
  { key: "zhu2009", citation: "Zhu et al. 2009, The oldest articulated osteichthyan reveals mosaic gnathostome characters, Nature 458:469" },
  { key: "niedzwiedzki2010", citation: "Niedźwiedzki et al. 2010, Tetrapod trackways from the early Middle Devonian period of Poland, Nature 463:43" },
  { key: "clack2012", citation: "Clack 2012, Gaining Ground: The Origin and Evolution of Tetrapods, 2nd ed., Indiana University Press" },
  { key: "benton2015", citation: "Benton 2015, Vertebrate Palaeontology, 4th ed., Wiley-Blackwell" },
  { key: "kemp2005", citation: "Kemp 2005, The Origin and Evolution of Mammals, Oxford University Press" },
  { key: "luo2007", citation: "Luo 2007, Transformation and diversification in early mammal evolution, Nature 450:1011" },
  { key: "wilsonmantilla2021", citation: "Wilson Mantilla et al. 2021, Earliest Palaeocene purgatoriids and the initial radiation of stem primates, Royal Society Open Science 8:210050" },
  { key: "hublin2017", citation: "Hublin et al. 2017, New fossils from Jebel Irhoud, Morocco and the pan-African origin of Homo sapiens, Nature 546:289" },
  { key: "nesbitt2011", citation: "Nesbitt 2011, The early evolution of archosaurs, Bulletin of the American Museum of Natural History 352" },
  { key: "langer2010", citation: "Langer et al. 2010, The origin and early evolution of dinosaurs, Biological Reviews 85:55" },
  { key: "nesbitt2013", citation: "Nesbitt et al. 2013, The oldest dinosaur? A Middle Triassic dinosauriform from Tanzania, Biology Letters 9:20120949" },
  { key: "brusatte2015", citation: "Brusatte et al. 2015, The extinction of the dinosaurs, Biological Reviews 90:628" },
  { key: "dallavecchia2013", citation: "Dalla Vecchia 2013, Triassic pterosaurs, Geological Society of London Special Publications 379:119" },
  { key: "motani2009", citation: "Motani 2009, The evolution of marine reptiles, Evolution: Education and Outreach 2:224" },
  { key: "fischer2016", citation: "Fischer et al. 2016, Extinction of fish-shaped marine reptiles associated with reduced evolutionary rates and global environmental volatility, Nature Communications 7:10825" },
  { key: "xu2011", citation: "Xu et al. 2011, An Archaeopteryx-like theropod from China and the origin of Avialae, Nature 475:465" },
  { key: "rauhut2018", citation: "Rauhut, Foth & Tischlinger 2018, The oldest Archaeopteryx (Theropoda: Avialiae), PeerJ 6:e4191" },
  { key: "longrich2011", citation: "Longrich, Tokaryk & Field 2011, Mass extinction of birds at the Cretaceous-Paleogene boundary, PNAS 108:15253" },
  { key: "field2020", citation: "Field et al. 2020, Late Cretaceous neornithine from Europe illuminates the origins of crown birds, Nature 579:397" },
  { key: "mayr2009", citation: "Mayr 2009, Paleogene Fossil Birds, Springer" },
  { key: "slack2006", citation: "Slack et al. 2006, Early penguin fossils, plus mitochondrial genomes, calibrate avian evolution, Molecular Biology and Evolution 23:1144" },
  { key: "boles1995", citation: "Boles 1995, The world's oldest songbird, Nature 374:21" },
  { key: "anderson2006", citation: "Anderson 2006, Biology of the Ubiquitous House Sparrow, Oxford University Press" },
  { key: "barnosky2011", citation: "Barnosky et al. 2011, Has the Earth's sixth mass extinction already arrived?, Nature 471:51 (species-loss estimates)" },
  { key: "raup1982", citation: "Raup & Sepkoski 1982, Mass extinctions in the marine fossil record, Science 215:1501" },
  { key: "burgess2014", citation: "Burgess, Bowring & Shen 2014, High-precision timeline for Earth's most severe extinction, PNAS 111:3316" },
  { key: "blackburn2013", citation: "Blackburn et al. 2013, Zircon U-Pb geochronology links the end-Triassic extinction with the Central Atlantic Magmatic Province, Science 340:941" },
  { key: "renne2013", citation: "Renne et al. 2013, Time scales of critical events around the Cretaceous-Paleogene boundary, Science 339:684" },
  { key: "mcghee2013", citation: "McGhee 2013, When the Invasion of Land Failed: The Legacy of the Devonian Extinctions, Columbia University Press" },
  { key: "harper2014", citation: "Harper, Hammarlund & Rasmussen 2014, End Ordovician extinctions: a coincidence of causes, Gondwana Research 25:1294" },
];

export interface TaxonFact {
  id: string;
  name: string;            // scientific name of the clade or species
  common: string;
  rank: "domain" | "clade" | "kingdom" | "phylum" | "class" | "order" | "family" | "genus" | "species";
  parent: string | null;
  first: Range;            // first appearance, Ma
  last: Range | null;      // last appearance, Ma; null = still living
  ref: string[];           // SOURCES keys
  note?: string;
}

const T = (id: string, name: string, common: string, rank: TaxonFact["rank"], parent: string | null, first: Range, last: Range | null, ref: string[], note?: string): TaxonFact =>
  ({ id, name, common, rank, parent, first, last, ref, note });

export const TAXA: TaxonFact[] = [
  T("life", "Life (LUCA lineage)", "all living things", "clade", null, [3480, 4200], null, ["moody2024", "vankranendonk2008"], "Earliest widely accepted fossils (stromatolites) about 3.48 Ga; molecular-clock estimates put the last universal common ancestor near 4.2 Ga."),
  T("bacteria", "Bacteria", "bacteria", "domain", "life", [3480, 4000], null, ["moody2024", "vankranendonk2008"]),
  T("archaea", "Archaea", "archaea", "domain", "life", [3480, 4000], null, ["moody2024"]),
  T("eukaryota", "Eukaryota", "cells with a nucleus", "domain", "archaea", [1630, 1800], null, ["miao2019"], "Placed inside the archaeal branch, as most recent analyses do."),
  T("archaeplastida", "Archaeplastida", "plants and algae", "kingdom", "eukaryota", [1030, 1100], null, ["gibson2018"], "Bangiomorpha, a red alga, about 1.05 Ga."),
  T("embryophyta", "Embryophyta", "land plants", "clade", "archaeplastida", [470, 515], null, ["morris2018"], "Oldest spores about 470 Ma; molecular clocks somewhat older."),
  T("angiospermae", "Angiospermae", "flowering plants", "clade", "embryophyta", [125, 140], null, ["friis2011"]),
  T("fungi", "Fungi", "fungi", "kingdom", "eukaryota", [890, 1010], null, ["loron2019"], "Ourasphaira, about 0.9 to 1.0 Ga."),
  T("metazoa", "Metazoa", "animals", "kingdom", "eukaryota", [558, 635], null, ["bobrovskiy2018", "erwin2011"], "Dickinsonia about 558 Ma; older biomarker claims are debated, hence the wide range."),
  T("bilateria", "Bilateria", "bilaterian animals", "clade", "metazoa", [555, 580], null, ["erwin2011"]),
  T("arthropoda", "Arthropoda", "arthropods", "phylum", "bilateria", [521, 537], null, ["paterson2019", "erwin2011"]),
  T("trilobita", "Trilobita", "trilobites", "class", "arthropoda", [520, 522], [251.9, 252.2], ["paterson2019", "fortey2004"], "Present for almost 270 million years; the last disappear at the end-Permian extinction."),
  T("mollusca", "Mollusca", "molluscs", "phylum", "bilateria", [530, 555], null, ["erwin2011"]),
  T("ammonoidea", "Ammonoidea", "ammonites", "order", "mollusca", [409, 415], [66.0, 66.1], ["becker2012", "landman2014"], "Survived three of the Big Five, not the fourth one they met."),
  T("chordata", "Chordata", "chordates", "phylum", "bilateria", [518, 540], null, ["shu1999", "erwin2011"]),
  T("vertebrata", "Vertebrata", "vertebrates", "clade", "chordata", [517, 520], null, ["shu1999"], "Haikouichthys and Myllokunmingia, Chengjiang biota, about 518 Ma."),
  T("conodonta", "Conodonta", "conodonts", "class", "vertebrata", [495, 510], [201.3, 201.6], ["donoghue2000", "benton2015"], "Eel-like early vertebrates known mostly from their teeth; gone at the end-Triassic extinction."),
  T("gnathostomata", "Gnathostomata", "jawed vertebrates", "clade", "vertebrata", [436, 445], null, ["andreev2022"]),
  T("placodermi", "Placodermi", "armoured fishes", "class", "gnathostomata", [436, 440], [358.9, 359.3], ["young2010"], "The dominant Devonian vertebrates; the last vanish at the end of the Devonian."),
  T("osteichthyes", "Osteichthyes", "bony fishes", "clade", "gnathostomata", [423, 427], null, ["zhu2009"], "Guiyu, about 423 Ma."),
  T("sarcopterygii", "Sarcopterygii", "lobe-finned fishes", "clade", "osteichthyes", [415, 425], null, ["zhu2009", "benton2015"]),
  T("tetrapoda", "Tetrapoda", "four-limbed vertebrates", "clade", "sarcopterygii", [365, 395], null, ["niedzwiedzki2010", "clack2012"], "Trackways about 395 Ma; Ichthyostega bodies about 365 Ma."),
  T("amniota", "Amniota", "amniotes", "clade", "tetrapoda", [316, 322], null, ["benton2015"], "Hylonomus, about 318 Ma."),
  T("synapsida", "Synapsida", "synapsids (mammal line)", "clade", "amniota", [306, 312], null, ["kemp2005"]),
  T("gorgonopsia", "Gorgonopsia", "gorgonopsians", "clade", "synapsida", [265, 270], [251.9, 252.2], ["kemp2005"], "Sabre-toothed top predators of the late Permian."),
  T("mammalia", "Mammalia", "mammals", "class", "synapsida", [165, 178], null, ["luo2007"], "Crown mammals; mammal-like mammaliaforms go back to about 205 Ma."),
  T("primates", "Primates", "primates", "order", "mammalia", [65.0, 66.0], null, ["wilsonmantilla2021"], "Purgatorius, within about 100,000 years of the K-Pg boundary."),
  T("homo_sapiens", "Homo sapiens", "modern humans", "species", "primates", [0.28, 0.35], null, ["hublin2017"], "Jebel Irhoud, about 315,000 years ago."),
  T("reptilia", "Reptilia", "reptiles (sauropsids)", "clade", "amniota", [312, 318], null, ["benton2015"]),
  T("ichthyosauria", "Ichthyosauria", "ichthyosaurs", "order", "reptilia", [247, 249], [93.9, 94.5], ["motani2009", "fischer2016"], "Gone about 28 million years before the K-Pg impact: not every Mesozoic reptile died with the dinosaurs."),
  T("plesiosauria", "Plesiosauria", "plesiosaurs", "order", "reptilia", [201, 203], [66.0, 66.1], ["benton2015"]),
  T("mosasauridae", "Mosasauridae", "mosasaurs", "family", "reptilia", [98, 100], [66.0, 66.1], ["benton2015"]),
  T("archosauria", "Archosauria", "archosaurs", "clade", "reptilia", [247, 252], null, ["nesbitt2011"]),
  T("crocodylomorpha", "Crocodylomorpha", "crocodile line", "clade", "archosauria", [228, 235], null, ["nesbitt2011"]),
  T("pterosauria", "Pterosauria", "pterosaurs", "order", "archosauria", [215, 228], [66.0, 66.1], ["dallavecchia2013", "brusatte2015"]),
  T("dinosauria", "Dinosauria", "dinosaurs", "clade", "archosauria", [231, 243], null, ["langer2010", "nesbitt2013"], "Unambiguous dinosaurs about 231 Ma; Nyasasaurus, about 243 Ma, may be one. Still living, as birds."),
  T("ornithischia", "Ornithischia", "bird-hipped dinosaurs", "clade", "dinosauria", [199, 230], [66.0, 66.1], ["langer2010", "brusatte2015"], "Triassic members are debated, hence the wide range."),
  T("triceratops", "Triceratops", "Triceratops", "genus", "ornithischia", [66.0, 68.0], [66.0, 66.1], ["brusatte2015"]),
  T("sauropodomorpha", "Sauropodomorpha", "long-necked dinosaurs", "clade", "dinosauria", [228, 233], [66.0, 66.1], ["langer2010", "brusatte2015"]),
  T("titanosauria", "Titanosauria", "titanosaurs", "clade", "sauropodomorpha", [125, 140], [66.0, 66.1], ["brusatte2015"]),
  T("theropoda", "Theropoda", "theropods", "clade", "dinosauria", [228, 233], null, ["langer2010"], "Still living, as birds."),
  T("tyrannosaurus", "Tyrannosaurus", "Tyrannosaurus", "genus", "theropoda", [66.0, 68.5], [66.0, 66.1], ["brusatte2015"]),
  T("coelurosauria", "Coelurosauria", "coelurosaurs", "clade", "theropoda", [160, 170], null, ["benton2015"]),
  T("dromaeosauridae", "Dromaeosauridae", "raptors", "family", "coelurosauria", [125, 167], [66.0, 66.1], ["brusatte2015"], "Teeth may extend the record to about 167 Ma; skeletons from about 125 Ma."),
  T("paraves", "Paraves", "paravians", "clade", "coelurosauria", [158, 165], null, ["xu2011"], "Anchiornis, about 160 Ma."),
  T("avialae", "Avialae", "birds and their closest relatives", "clade", "paraves", [150, 160], null, ["xu2011", "rauhut2018"]),
  T("archaeopteryx", "Archaeopteryx", "Archaeopteryx", "genus", "avialae", [148.5, 152.0], [148.5, 150.8], ["rauhut2018"]),
  T("enantiornithes", "Enantiornithes", "opposite birds", "clade", "avialae", [128, 131], [66.0, 66.1], ["longrich2011"], "The most diverse Cretaceous birds, wiped out at the boundary."),
  T("aves", "Aves (Neornithes)", "crown birds", "class", "avialae", [66.7, 72], null, ["field2020"], "Asteriornis, 66.7 Ma, is the oldest well-dated crown bird."),
  T("palaeognathae", "Palaeognathae", "ostriches, kiwis, tinamous", "clade", "aves", [58, 66], null, ["mayr2009"]),
  T("neognathae", "Neognathae", "all other living birds", "clade", "aves", [66.7, 72], null, ["field2020"]),
  T("galloanserae", "Galloanserae", "fowl and waterfowl", "clade", "neognathae", [66.7, 68], null, ["field2020"]),
  T("neoaves", "Neoaves", "most living birds", "clade", "neognathae", [61, 66], null, ["slack2006", "mayr2009"]),
  T("sphenisciformes", "Sphenisciformes", "penguins", "order", "neoaves", [60, 62], null, ["slack2006"], "Waimanu, about 61 Ma."),
  T("passeriformes", "Passeriformes", "perching birds", "order", "neoaves", [52, 55], null, ["boles1995"]),
  T("passer_domesticus", "Passer domesticus", "house sparrow", "species", "passeriformes", [0.01, 0.5], null, ["anderson2006"], "The species' fossil record is short and uncertain; the range is deliberately wide."),
];

export interface ExtinctionFact { id: string; name: string; age: Range; estimatedLossPct: number; lossOf: string; durationNote: string; description: string; ref: string[] }
export const EXTINCTIONS: ExtinctionFact[] = [
  { id: "end-ordovician", name: "End-Ordovician", age: [443.1, 445.2], estimatedLossPct: 86, lossOf: "species", durationNote: "two pulses within the Hirnantian stage", description: "Glaciation and sea-level fall, then warming; marine invertebrates hit hardest.", ref: ["barnosky2011", "raup1982", "harper2014", "ics2023"] },
  { id: "late-devonian", name: "Late Devonian", age: [358.9, 372.2], estimatedLossPct: 75, lossOf: "species", durationNote: "a series of pulses, chiefly the Kellwasser (~372 Ma) and Hangenberg (~359 Ma) events", description: "Reef ecosystems collapse; the armoured placoderms disappear by the end.", ref: ["barnosky2011", "raup1982", "mcghee2013"] },
  { id: "end-permian", name: "End-Permian", age: [251.88, 251.94], estimatedLossPct: 96, lossOf: "species", durationNote: "about 60,000 years (± 48,000)", description: "The largest: Siberian Traps volcanism, warming and ocean acidification. Trilobites end here.", ref: ["barnosky2011", "burgess2014"] },
  { id: "end-triassic", name: "End-Triassic", age: [201.3, 201.6], estimatedLossPct: 80, lossOf: "species", durationNote: "tied to the onset of the Central Atlantic Magmatic Province", description: "Clears the way for dinosaurs to dominate the Jurassic. Conodonts end here.", ref: ["barnosky2011", "blackburn2013"] },
  { id: "k-pg", name: "Cretaceous–Paleogene (K-Pg)", age: [66.0, 66.05], estimatedLossPct: 76, lossOf: "species", durationNote: "the Chicxulub impact at 66.04 Ma; ecosystem collapse within about 30,000 years", description: "Non-avian dinosaurs, pterosaurs, plesiosaurs, mosasaurs and ammonites vanish; crown birds and mammals survive.", ref: ["barnosky2011", "renne2013", "brusatte2015"] },
];

export interface TimeUnit { name: string; level: "eon" | "era" | "period"; start: number; end: number }
/** ICS v2023/09 boundaries (Ma). The Hadean's start is the age of the Earth, about 4,567 Ma. */
export const TIMESCALE: TimeUnit[] = [
  { name: "Hadean", level: "eon", start: 4567, end: 4031 }, { name: "Archean", level: "eon", start: 4031, end: 2500 },
  { name: "Proterozoic", level: "eon", start: 2500, end: 538.8 }, { name: "Phanerozoic", level: "eon", start: 538.8, end: 0 },
  { name: "Paleozoic", level: "era", start: 538.8, end: 251.902 }, { name: "Mesozoic", level: "era", start: 251.902, end: 66.0 }, { name: "Cenozoic", level: "era", start: 66.0, end: 0 },
  { name: "Cambrian", level: "period", start: 538.8, end: 486.85 }, { name: "Ordovician", level: "period", start: 486.85, end: 443.1 },
  { name: "Silurian", level: "period", start: 443.1, end: 419.62 }, { name: "Devonian", level: "period", start: 419.62, end: 358.86 },
  { name: "Carboniferous", level: "period", start: 358.86, end: 298.9 }, { name: "Permian", level: "period", start: 298.9, end: 251.902 },
  { name: "Triassic", level: "period", start: 251.902, end: 201.4 }, { name: "Jurassic", level: "period", start: 201.4, end: 143.1 },
  { name: "Cretaceous", level: "period", start: 143.1, end: 66.0 }, { name: "Paleogene", level: "period", start: 66.0, end: 23.04 },
  { name: "Neogene", level: "period", start: 23.04, end: 2.58 }, { name: "Quaternary", level: "period", start: 2.58, end: 0 },
];
export const TIMESCALE_REF = "ics2023";
export const EARTH_AGE_MA = 4567;
