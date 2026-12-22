/** Fournisseurs trouvés pour la trousse (JP, 22 déc. 2026 : « surtout Alibaba, trouve-moi 2 à 4 intéressants et garde les liens »).
 *  Prix publics en dollars canadiens lus le 22 déc. 2026, jamais une soumission. Quand la page ne donne qu'une fourchette,
 *  on garde le haut : mieux vaut une bonne surprise. Transport d'une pièce = hypothèse prudente, à confirmer.
 *  Règles pures, testées (supplier-options.test.ts). */

export const PRICES_READ_ON = "2026-12-22";
/** TPS + TVQ : l'académie n'est pas inscrite aux taxes, elle ne les récupère pas. C'est donc un vrai coût. */
export const TAX_RATE = 0.14975;
/** Tarif des douanes du Canada 2026 : chandails, shorts et manteaux 18 %, bas 16 %, boîtes de carton 0 %. */
export const DUTY = { vetement: 0.18, bas: 0.16, aucun: 0 } as const;

export interface SupplierOption {
  id: string;
  /** Article de la trousse (`LaunchProduct.id`). */
  product: string;
  supplier: string;
  what: string;
  url: string;
  /** [quantité minimale, prix d'un en cents], du plus petit au plus grand ; vide = prix à demander. */
  tiers: [number, number][];
  /** Ajouté à chaque pièce (ex. pose des logos). */
  extraCents: number;
  shipCents: number;
  duty: number;
  trust: string;
  watch: string;
  /** Autres articles compris dans ce prix. */
  includes: string[];
  /** Une boîte : ce que coûte son envoi à une famille par Postes Canada (`postalCents`). */
  postCents?: number;
}
/** Postes Canada, Colis accélérés, Solutions pour petites entreprises, niveau 1 : le plus haut des tarifs proches (Laurentides,
 *  Montréal), par poids facturé en kg. Le carton est facturé au volume (cm³ ÷ 5000), pas au vrai poids. */
const POST_RATES: Record<string, number> = { "3.5": 1507, "5.5": 1760, "14": 2583 };
/** Supplément carburant de la semaine du 21 décembre 2026 ; il change chaque semaine. */
export const FUEL_RATE = 0.36;
export const postalCents = (kg: "3.5" | "5.5" | "14") => Math.round(POST_RATES[kg] * (1 + FUEL_RATE) * (1 + TAX_RATE));
/** Concept 1 dans son carton : 54 × 65 × 20 cm. Concept 2 : 44 × 34 × 18 cm. Boîte simple : 40 × 30 × 14 cm. */
export const BOX_POST = { ecusson: postalCents("14"), rectangle: postalCents("5.5"), simple: postalCents("3.5") };
const ali = (slug: string) => `https://www.alibaba.com/product-detail/${slug}.html`;
const o = (x: Pick<SupplierOption, "id" | "product" | "supplier" | "what" | "url" | "tiers"> & Partial<SupplierOption>): SupplierOption => ({ extraCents: 0, shipCents: 0, duty: 0, trust: "", watch: "", includes: [], ...x });

export const SUPPLIER_OPTIONS: SupplierOption[] = [
  o({ id: "chengyun", product: "chandail", supplier: "Fujian Shishi Chengyun Clothes", what: "Chandail + short jeunesse, sublimés", url: ali("Custom-Soccer-Jersey-Set-Youth-Gradient_1602048569474"), tiers: [[10, 1453], [500, 1380], [1000, 1235], [2000, 1017]], extraCents: 146, shipCents: 350, duty: DUTY.vetement, includes: ["short"], trust: "4,8 sur 5 (350 avis), 5 ans, 98 % livré à temps", watch: "Logos comptés à 1,46 $ de plus. Demander un échantillon coupe fille." }),
  o({ id: "marshal", product: "chandail", supplier: "Guangzhou Marshal Clothes", what: "Chandail seul, sublimé", url: ali("Custom-Soccer-Jersey-Uniform-Polyester-Sublimation_1601110042537"), tiers: [[10, 1525], [50, 1380], [500, 1235], [1000, 1090]], shipCents: 250, duty: DUTY.vetement, trust: "4,9 sur 5 (608 avis), 15 ans, 99 % livré à temps", watch: "Le plus solide des quatre. Il fait aussi des ensembles pour enfants : demander le prix avec le short." }),
  o({ id: "kuzhida", product: "chandail", supplier: "Quanzhou Kuzhida Sports", what: "Chandail + short, sublimés", url: ali("Factory-OEM-Custom-Football-Uniform-Quick_10000032292095"), tiers: [[2, 958], [10, 812], [50, 754], [200, 725]], shipCents: 350, duty: DUTY.vetement, includes: ["short"], trust: "4,8 sur 5 (342 avis), 4 ans, 100 % livré à temps", watch: "Prix très bas, tissu léger (140 g). Un supplément pour notre dessin est affiché : le faire préciser." }),
  o({ id: "qeok", product: "chandail", supplier: "Qeok (Guangdong) Clothing", what: "Chandail + short, nom, numéro et logo", url: ali("Custom-Made-Only-Black-Pink-Sublimated_1601966924229"), tiers: [[10, 807]], shipCents: 350, duty: DUTY.vetement, includes: ["short"], trust: "4,7 sur 5 (14 avis), 17 ans", watch: "Peu d'avis. Prix affiché de 4,36 à 8,07 $." }),

  o({ id: "kangyi", product: "bas", supplier: "Haining Kangyi Knitting", what: "Bas de soccer blancs, longs", url: ali("Custom-High-Quality-Knee-High-Long_1601699671846"), tiers: [[200, 233]], shipCents: 100, duty: DUTY.bas, trust: "4,9 sur 5 (50 avis), 8 ans", watch: "Minimum 200 paires : bon pour deux saisons, les bas restent blancs." }),
  o({ id: "compports", product: "bas", supplier: "Zhejiang Compports Sports Socks", what: "Bas jeunesse au genou, antidérapants", url: ali("Wholesale-Custom-Youth-Knee-High-Soccer_1601758497490"), tiers: [[200, 156]], shipCents: 100, duty: DUTY.bas, trust: "4,8 sur 5 (91 avis), 4 ans", watch: "Le moins cher, déjà en tailles jeunesse." }),
  o({ id: "neweast", product: "bas", supplier: "Zhuji Neweast", what: "Bas de soccer antidérapants avec logo", url: ali("New-East-Oem-Customized-Logo-Design_1602049833946"), tiers: [[100, 339]], shipCents: 100, duty: DUTY.bas, trust: "4,9 sur 5 (21 avis), 3 ans", watch: "Minimum 100 paires seulement. Affiché pour hommes : demander les tailles jeunesse." }),

  o({ id: "tshirtca", product: "impression", supplier: "T-Shirt.ca", what: "Transferts imprimés au Canada, posés chez nous", url: "https://t-shirt.ca/dtf-gang-sheet-design-tool/", tiers: [[1, 725], [10, 687], [20, 676]], shipCents: 50, trust: "Imprimé au Canada, souvent envoyé le jour même", watch: "Compté à un pied de feuille (22 po de large) par chandail : prénom et numéro. Tester 10 lavages sur le tissu foncé." }),

  o({ id: "puresun", product: "cadeau", supplier: "Yiwu Puresun Garment", what: "Imperméable enfant à capuche, imprimé", url: ali("New-Custom-Print-Children-s-Hooded_1601522635024"), tiers: [[30, 1337]], shipCents: 400, duty: DUTY.vetement, trust: "Petite quantité acceptée", watch: "Affiché de 7,25 à 13,37 $. Vérifier s'il est vraiment imperméable." }),
  o({ id: "rexpro", product: "cadeau", supplier: "Rexpro Wears", what: "Manteau de pluie de soccer, clubs et enfants", url: ali("Custom-White-Men-Soccer-Training-Rain_11000031393641"), tiers: [[34, 1308]], shipCents: 400, duty: DUTY.vetement, trust: "4,5 sur 5 (9 avis), 2 ans, Pakistan", watch: "Peu d'avis." }),
  o({ id: "hannuo", product: "cadeau", supplier: "Yiwu Hannuo", what: "Coupe-vent imperméable avec logo", url: ali("Hot-Selling-Portable-Custom-Logo-Waterproof_1600957554848"), tiers: [[100, 414]], shipCents: 400, duty: DUTY.vetement, trust: "4,9 sur 5 (6 avis), 7 ans", watch: "Très bas prix, tissu mince. Demander les tailles enfant." }),

  o({ id: "passion", product: "camp-chandail", supplier: "Shijiazhuang Passion", what: "T-shirt simple avec logo, enfants et adultes", url: ali("Custom-logo-Cvc-Polyester-Multicolor-Breathable_1600694620521"), tiers: [[100, 255]], shipCents: 120, duty: DUTY.vetement, trust: "4,8 sur 5 (15 avis), 5 ans", watch: "Logo compris. Affiché de 2,11 à 2,55 $." }),
  o({ id: "novotex", product: "camp-chandail", supplier: "Zhejiang Zhongda Novotex", what: "T-shirt ou polo d'école avec logo", url: ali("High-Quality-Customization-Logo-All-Ages_1601375742994"), tiers: [[10, 552]], shipCents: 120, duty: DUTY.vetement, trust: "4,6 sur 5 (55 avis), 7 ans", watch: "Plus beau tissu, dès 10 pièces. Affiché de 3,20 à 5,52 $." }),
  o({ id: "dreamber", product: "camp-chandail", supplier: "Jinhua Dreamber Clothing", what: "T-shirt blanc uni, à imprimer chez nous", url: ali("Sublimation-Blanks-Tshirts-100-Polyester-t_1601736266504"), tiers: [[2, 109]], shipCents: 120, duty: DUTY.vetement, trust: "4,5 sur 5 (59 avis), 4 ans, 730 vendus", watch: "Le moins cher, mais sans logo : il faut le poser nous-mêmes." }),

  o({ id: "fengsheng", product: "boite", postCents: BOX_POST.rectangle, supplier: "Guangzhou Fengsheng Paper Products", what: "Concept 2 : couvercle à charnière et tiroir en bas", url: ali("Custom-Rigid-Gift-Box-with-a_1601966033356"), tiers: [[300, 1453]], shipCents: 700, trust: "4,7 sur 5 (59 avis), 98 % livré à temps", watch: "Fait déjà ce modèle. Affiché de 1,46 à 14,53 $ : le haut est pris, notre boîte est grande." }),
  o({ id: "hengxinshun", product: "boite", postCents: BOX_POST.ecusson, supplier: "Dongguan Hengxinshun Paper", what: "Concept 1 : boîte rigide de forme irrégulière", url: ali("High-End-Custom-Size-Creative-Design_1602035087012"), tiers: [], shipCents: 1400, trust: "9 ans, 4,9 sur 5 (53 avis)", watch: "Prix affiché pour une petite boîte, inutilisable pour la nôtre. Échantillon à 145,23 $." }),
  o({ id: "brothersbox", product: "boite", postCents: BOX_POST.ecusson, supplier: "Dongguan Brothersbox", what: "Concept 1 : boîtes rigides de forme spéciale (cœur)", url: ali("Premium-Oem-Custom-New-Year-Heart_1601981193282"), tiers: [], shipCents: 1400, trust: "10 ans, 4,8 sur 5 (16 avis), expose en Angleterre", watch: "2,18 à 4,36 $ pour un petit cœur. Demander le prix de l'écusson, moule compris." }),
  o({ id: "fussen", product: "boite", postCents: BOX_POST.simple, supplier: "Tianjin Fussen Digital Technology", what: "Boîte normale de luxe : rigide noire, aimant, logo", url: ali("Custom-Logo-Luxury-Box-Magnetic-Closure_1601112087040"), tiers: [[100, 805], [500, 483], [1000, 321], [1500, 163]], shipCents: 350, trust: "4,9 sur 5 (529 avis), 6 ans, 100 % livré à temps, 37 000 vendues", watch: "Le plus sûr pour une belle boîte simple dès 100. Prix à confirmer à notre taille." }),
  o({ id: "inkspirex", product: "boite", postCents: BOX_POST.simple, supplier: "InkspireX Printing (Shanghai)", what: "Boîte normale : couvercle et base, rigide", url: ali("Custom-Luxury-Logo-Printed-Elegant-Rigid_1601605816819"), tiers: [[300, 509], [500, 436], [5000, 262]], shipCents: 350, trust: "4,9 sur 5 (86 avis), 2 ans, 100 % livré à temps", watch: "Prix à confirmer à notre taille." }),
  o({ id: "shuanglin", product: "boite", postCents: BOX_POST.simple, supplier: "Fuzhou Shuanglin Color Printing", what: "Boîte postale ordinaire en carton, avec logo", url: ali("Recycled-Kraft-Paper-Box-Corrugated-Mailer_1601215288142"), tiers: [[500, 57]], shipCents: 100, trust: "4,8 sur 5 (42 avis), 19 ans, 10 000 vendues", watch: "La moins chère, arrive à plat. Prix à confirmer à notre taille." })
];

export const optionsFor = (product: string) => SUPPLIER_OPTIONS.filter((x) => x.product === product);
export const optionById = (id: string) => SUPPLIER_OPTIONS.find((x) => x.id === id) ?? null;

/** Prix d'une pièce à cette quantité ; sous le minimum, le premier palier (il faudra commander le minimum). */
export function priceAt(x: SupplierOption, qty: number): number | null {
  if (!x.tiers.length) return null;
  const tier = [...x.tiers].reverse().find(([min]) => qty >= min) ?? x.tiers[0];
  return tier[1] + x.extraCents;
}
export const minOrder = (x: SupplierOption) => x.tiers[0]?.[0] ?? 0;

export interface BuyLine {
  optionId: string;
  priceCents: number;
  shipCents: number;
  duty: number;
}
export interface Landed {
  priceCents: number;
  shipCents: number;
  dutyCents: number;
  taxCents: number;
  totalCents: number;
}
/** Ce qu'une pièce coûte vraiment rendue ici : achat, transport, douane (sur l'achat), taxes (sur le tout). */
export function landed(b: Pick<BuyLine, "priceCents" | "shipCents" | "duty">): Landed {
  const dutyCents = Math.round(b.priceCents * b.duty);
  const before = b.priceCents + b.shipCents + dutyCents;
  const taxCents = Math.round(before * TAX_RATE);
  return { priceCents: b.priceCents, shipCents: b.shipCents, dutyCents, taxCents, totalCents: before + taxCents };
}

type KitItem = { id: string; name: string; for: string; unitCents: number | null; buy?: BuyLine | null; qty?: number | null };

/** Choisir un fournisseur : son prix à cette quantité remplit l'article, et ce qu'il comprend déjà tombe à 0 $. */
export const INCLUDED = "Compris dans le prix du chandail.";
export function chooseSupplier<T extends KitItem & { estimate: boolean; supplier: string; url: string; quality: string; note: string }>(products: T[], productId: string, option: SupplierOption, qty: number): T[] {
  const price = priceAt(option, qty);
  return products.map((p) => {
    if (p.id === productId) {
      const buy = price === null ? null : { optionId: option.id, priceCents: price, shipCents: option.shipCents, duty: option.duty };
      // Sous le minimum du fournisseur, on paie le minimum ; en changeant de fournisseur, son minimum s'en va.
      const before = p.buy ? optionById(p.buy.optionId) : null;
      const qtyFixed = before && p.qty === minOrder(before) ? null : (p.qty ?? null);
      return { ...p, qty: qty < minOrder(option) ? minOrder(option) : qtyFixed, buy, unitCents: buy ? landed(buy).totalCents : null, estimate: true, supplier: option.supplier, url: option.url, quality: option.what, note: option.watch };
    }
    if (option.includes.includes(p.id)) return { ...p, buy: null, unitCents: 0, estimate: false, supplier: option.supplier, url: option.url, note: INCLUDED };
    // L'ancien choix comprenait cet article, le nouveau non : son prix redevient à trouver.
    if (productId === "chandail" && p.note === INCLUDED) return { ...p, buy: null, unitCents: null, supplier: "", url: "", note: "" };
    return p;
  });
}

export interface YearsPlan {
  perGirlCents: number;
  bought: number;
  totalCents: number;
  missing: string[];
}
/** Plusieurs saisons : les prix sont repris à la quantité d'une saison. La réserve de 10 % n'est achetée qu'une fois par
 *  couleur (blanc l'été, noir l'hiver), puis reprise un an plus tard. */
export function yearsPlan(products: KitItem[], ids: string[] | null, girls: number, seasons: number): YearsPlan {
  const items = products.filter((p) => p.for === "joueuse" && (!ids || ids.includes(p.id)));
  const reserve = seasons > 0 ? Math.ceil(girls * 0.1) * Math.min(2, seasons) : 0;
  const unit = (p: KitItem) => {
    const x = p.buy ? optionById(p.buy.optionId) : null;
    const price = x ? priceAt(x, Math.ceil(girls * 1.1)) : null;
    return p.buy && price !== null ? landed({ ...p.buy, priceCents: price }).totalCents : p.unitCents;
  };
  const perGirlCents = items.reduce((s, p) => s + (unit(p) ?? 0), 0);
  const bought = girls * seasons + reserve;
  return { perGirlCents, bought, totalCents: perGirlCents * bought, missing: items.filter((p) => unit(p) === null).map((p) => p.name) };
}
