/**
 * ILLUSTRATIVE SAMPLE DATA. Every fixture, prediction, player and stat here is generated.
 * Club and competition names are real; all people (players, coaches, referees) are fictional.
 *
 * Public API (what a real data adapter must provide):
 *   SPORTS, COMPETITIONS, getFixtures(sport, dayOffset, now), getHeroFixture(now),
 *   getTipOfTheDay(now), ACCURACY_30D, RECENT_RESULTS, todayEventCount(sport, now)
 */
import { basketballCommentary, footballCommentary, golfCommentary, tennisCommentary } from "./commentary";
import type {
  Absence, Competition, Confidence, FormResult, Fixture, GolfEvent, GolfPlayer, H2HMeeting,
  KeyPlayer, Lineup, LineupPlayer, MarketGroup, MatchFixture, Side, Sport, SportId, StandingRow, Status,
} from "./types";

/* ----------------------------- helpers ----------------------------- */

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;
const pick = <T,>(r: Rand, arr: readonly T[]) => arr[Math.floor(r() * arr.length)];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const pct = (p: number) => Math.round(p * 100);
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function shuffle<T>(r: Rand, arr: T[]) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function poissonP(k: number, l: number) { let f = 1; for (let i = 2; i <= k; i++) f *= i; return (Math.exp(-l) * l ** k) / f; }
function poissonSample(r: Rand, l: number) { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; }
const logistic = (x: number) => 1 / (1 + Math.exp(-x));
const confidenceOf = (p: number): Confidence => (p >= 0.6 ? "High" : p >= 0.47 ? "Medium" : "Low");
const surname = (full: string) => full.split(" ").slice(-1)[0];

export function dayStart(offset: number, now: Date) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
}

/* ----------------------------- sports ----------------------------- */

export const SPORTS: Sport[] = [
  { id: "football", name: "Football", tagline: "Goals, xG & form", description: "Score, result and goal-market probabilities from a model trained on expected goals, form and home advantage.", competitions: ["Premier League", "La Liga", "Serie A", "Bundesliga", "FA Cup"] },
  { id: "basketball", name: "Basketball", tagline: "Pace, spreads & totals", description: "Projected final scores, spread and total probabilities, quarter-by-quarter flow and player outlooks.", competitions: ["NBA", "EuroLeague", "NCAA", "Liga ACB"] },
  { id: "tennis", name: "Tennis", tagline: "Serve, return & surface", description: "Set-score forecasts built on serve and return efficiency, surface splits and head-to-head history.", competitions: ["ATP Tour", "WTA Tour", "ATP Challenger", "ITF World Tour"] },
  { id: "golf", name: "Golf", tagline: "Strokes gained & course fit", description: "Win and top-5 probabilities from strokes-gained profiles, course fit and live round simulation.", competitions: ["PGA Tour", "DP World Tour", "LPGA Tour", "Korn Ferry Tour"] },
];

/* --------------------------- fictional people --------------------------- */

const SURNAMES = ["Okafor", "Lindqvist", "Moreau", "Haddad", "Brennan", "Castillo", "Varga", "Nakamura", "Petrov", "Asante", "Kowalski", "Duarte", "Fischer", "Rinaldi", "Mensah", "Larsen", "Quinn", "Delgado", "Sorensen", "Adeyemi", "Novak", "Barros", "Whitfield", "Ekström", "Mbeki", "Lucchesi", "Navarro", "Holt", "Ibáñez", "Kerr", "Volkov", "Achterberg", "Silva", "Dumont", "Yilmaz", "Hartmann", "Carver", "Osei", "Romero", "Janssen", "Pires", "Kovač", "Bellamy", "Arslan", "Ferreira", "Vidal", "Strand", "Toure"];
const INITIALS = "ABCDEGHJKLMNOPRSTVY";
const COACHES = ["Marco Valente", "Henrik Dahl", "Luis Ortega", "Tomas Kral", "Ian McAllister", "Paolo Serra", "Jens Vogel", "André Lacombe", "Ruben Esteves", "Graham Pike", "Dario Conti", "Stefan Brandt"];
const REFEREES = ["M. Calloway", "J. Pereira", "S. Hartley", "D. Romano", "F. Neumann", "A. Delacroix", "R. Gómez", "T. Whitmore"];
const playerName = (r: Rand) => `${INITIALS[Math.floor(r() * INITIALS.length)]}. ${pick(r, SURNAMES)}`;

/* ----------------------------- football ----------------------------- */

interface TeamDef { name: string; short: string; color: string; venue: string; city: string; pos: number; str: number; }
const T = (name: string, short: string, color: string, venue: string, city: string, pos: number, str: number): TeamDef => ({ name, short, color, venue, city, pos, str });

const FOOTBALL_TEAMS: Record<string, TeamDef[]> = {
  epl: [
    T("Arsenal", "ARS", "#DB0007", "Emirates Stadium", "London", 1, 0.86), T("Manchester City", "MCI", "#6CABDD", "Etihad Stadium", "Manchester", 2, 0.85),
    T("Liverpool", "LIV", "#C8102E", "Anfield", "Liverpool", 3, 0.84), T("Chelsea", "CHE", "#034694", "Stamford Bridge", "London", 4, 0.78),
    T("Aston Villa", "AVL", "#7A003C", "Villa Park", "Birmingham", 6, 0.72), T("Newcastle United", "NEW", "#3F3F46", "St James' Park", "Newcastle", 7, 0.71),
    T("Brighton & Hove Albion", "BHA", "#0057B8", "Amex Stadium", "Brighton", 9, 0.66), T("Tottenham Hotspur", "TOT", "#132257", "Tottenham Hotspur Stadium", "London", 11, 0.65),
    T("Everton", "EVE", "#003399", "Hill Dickinson Stadium", "Liverpool", 15, 0.55), T("Wolverhampton", "WOL", "#C99A06", "Molineux", "Wolverhampton", 19, 0.45),
  ],
  laliga: [
    T("Real Madrid", "RMA", "#8C6BB1", "Santiago Bernabéu", "Madrid", 1, 0.87), T("Barcelona", "BAR", "#A50044", "Spotify Camp Nou", "Barcelona", 2, 0.86),
    T("Atlético Madrid", "ATM", "#CB3524", "Metropolitano", "Madrid", 3, 0.78), T("Athletic Club", "ATH", "#EE2523", "San Mamés", "Bilbao", 5, 0.7),
    T("Villarreal", "VIL", "#C9A400", "Estadio de la Cerámica", "Villarreal", 4, 0.71), T("Real Betis", "BET", "#0BB363", "Benito Villamarín", "Seville", 7, 0.64),
    T("Real Sociedad", "RSO", "#0067B1", "Reale Arena", "San Sebastián", 10, 0.6), T("Sevilla", "SEV", "#D4001F", "Ramón Sánchez-Pizjuán", "Seville", 16, 0.52),
  ],
  seriea: [
    T("Inter", "INT", "#0068A8", "San Siro", "Milan", 1, 0.84), T("Napoli", "NAP", "#12A0D7", "Diego Armando Maradona", "Naples", 2, 0.81),
    T("Juventus", "JUV", "#52525B", "Allianz Stadium", "Turin", 4, 0.76), T("AC Milan", "MIL", "#D3151B", "San Siro", "Milan", 3, 0.77),
    T("Atalanta", "ATA", "#1E71B8", "Gewiss Stadium", "Bergamo", 5, 0.74), T("Roma", "ROM", "#970A2C", "Stadio Olimpico", "Rome", 6, 0.69),
    T("Lazio", "LAZ", "#4BA3DD", "Stadio Olimpico", "Rome", 8, 0.65), T("Bologna", "BOL", "#A21C26", "Renato Dall'Ara", "Bologna", 9, 0.63),
  ],
  bundesliga: [
    T("Bayern Munich", "FCB", "#DC052D", "Allianz Arena", "Munich", 1, 0.88), T("Bayer Leverkusen", "B04", "#E32221", "BayArena", "Leverkusen", 3, 0.77),
    T("Borussia Dortmund", "BVB", "#C9A400", "Signal Iduna Park", "Dortmund", 2, 0.78), T("RB Leipzig", "RBL", "#DD0741", "Red Bull Arena", "Leipzig", 4, 0.74),
    T("Eintracht Frankfurt", "SGE", "#E1000F", "Deutsche Bank Park", "Frankfurt", 5, 0.68), T("VfB Stuttgart", "VFB", "#E32219", "MHPArena", "Stuttgart", 7, 0.66),
    T("SC Freiburg", "SCF", "#3F3F46", "Europa-Park Stadion", "Freiburg", 8, 0.62), T("Werder Bremen", "SVW", "#1D9053", "Weserstadion", "Bremen", 12, 0.56),
  ],
  facup: [
    T("Bolton Wanderers", "BOL", "#263C7E", "Toughsheet Community Stadium", "Bolton", 4, 0.6), T("Stockport County", "STO", "#1F4E9C", "Edgeley Park", "Stockport", 3, 0.61),
    T("Wycombe Wanderers", "WYC", "#3D7AC7", "Adams Park", "High Wycombe", 6, 0.57), T("Barnsley", "BAR", "#C8102E", "Oakwell", "Barnsley", 9, 0.53),
    T("Bradford City", "BRA", "#8C2131", "Valley Parade", "Bradford", 2, 0.58), T("Notts County", "NCO", "#3F3F46", "Meadow Lane", "Nottingham", 5, 0.52),
    T("Port Vale", "PVA", "#52525B", "Vale Park", "Stoke-on-Trent", 7, 0.5), T("Chesterfield", "CHF", "#1E3A8A", "SMH Group Stadium", "Chesterfield", 11, 0.47),
  ],
};

/* --------------------------- basketball --------------------------- */

const BASKETBALL_TEAMS: Record<string, TeamDef[]> = {
  nba: [
    T("Oklahoma City Thunder", "OKC", "#007AC1", "Paycom Center", "Oklahoma City", 1, 0.9), T("Boston Celtics", "BOS", "#007A33", "TD Garden", "Boston", 1, 0.84),
    T("Denver Nuggets", "DEN", "#1D428A", "Ball Arena", "Denver", 3, 0.8), T("New York Knicks", "NYK", "#006BB6", "Madison Square Garden", "New York", 2, 0.79),
    T("Cleveland Cavaliers", "CLE", "#860038", "Rocket Arena", "Cleveland", 3, 0.81), T("Los Angeles Lakers", "LAL", "#552583", "Crypto.com Arena", "Los Angeles", 5, 0.72),
    T("Golden State Warriors", "GSW", "#1D428A", "Chase Center", "San Francisco", 7, 0.68), T("Milwaukee Bucks", "MIL", "#00471B", "Fiserv Forum", "Milwaukee", 6, 0.67),
  ],
  euroleague: [
    T("Real Madrid", "RMB", "#8C6BB1", "WiZink Center", "Madrid", 2, 0.82), T("Fenerbahçe Beko", "FEN", "#1C2E6E", "Ülker Sports Arena", "Istanbul", 1, 0.83),
    T("Panathinaikos", "PAO", "#007A3D", "OAKA Arena", "Athens", 3, 0.8), T("Olympiacos", "OLY", "#C8102E", "Peace and Friendship Stadium", "Piraeus", 4, 0.79),
    T("AS Monaco", "MON", "#D52B1E", "Salle Gaston Médecin", "Monaco", 5, 0.76), T("FC Barcelona", "FCB", "#A50044", "Palau Blaugrana", "Barcelona", 6, 0.74),
  ],
  ncaa: [
    T("Duke Blue Devils", "DUKE", "#003087", "Cameron Indoor Stadium", "Durham, NC", 2, 0.86), T("Kansas Jayhawks", "KU", "#0051BA", "Allen Fieldhouse", "Lawrence, KS", 6, 0.78),
    T("UConn Huskies", "UCON", "#0E1A3F", "Gampel Pavilion", "Storrs, CT", 4, 0.8), T("Houston Cougars", "HOU", "#C8102E", "Fertitta Center", "Houston, TX", 3, 0.82),
    T("Purdue Boilermakers", "PUR", "#9D7E30", "Mackey Arena", "West Lafayette, IN", 5, 0.79), T("Kentucky Wildcats", "UK", "#0033A0", "Rupp Arena", "Lexington, KY", 8, 0.75),
  ],
  acb: [
    T("Valencia Basket", "VBC", "#E85B0C", "Roig Arena", "Valencia", 1, 0.8), T("Unicaja Málaga", "UNI", "#2E7D32", "Martín Carpena", "Málaga", 2, 0.78),
    T("Baskonia", "BKN", "#1F3A8A", "Buesa Arena", "Vitoria-Gasteiz", 4, 0.72), T("Joventut Badalona", "JOV", "#15803D", "Palau Olímpic", "Badalona", 6, 0.66),
    T("Gran Canaria", "GCA", "#C9A400", "Gran Canaria Arena", "Las Palmas", 5, 0.68), T("La Laguna Tenerife", "TEN", "#1E3A8A", "Santiago Martín", "San Cristóbal de La Laguna", 3, 0.73),
  ],
};

/* ----------------------------- tennis ----------------------------- */

/** Teams per league, for table wording in the sample write-ups (cups have none). */
const LEAGUE_SIZE: Record<string, number | undefined> = { epl: 20, laliga: 20, seriea: 20, bundesliga: 18, ligue1: 18, eredivisie: 18, nba: 30, euroleague: 18, acb: 18 };

interface PlayerDef { name: string; flag: string; rank: number; str: number; }
const P = (name: string, flag: string, rank: number, str: number): PlayerDef => ({ name, flag, rank, str });
const TENNIS_PLAYERS: Record<string, PlayerDef[]> = {
  atp: [P("Luca Ferretti", "ITA", 4, 0.9), P("Mateo Álvarez", "ESP", 7, 0.86), P("Jonas Weber", "GER", 11, 0.82), P("Ethan Brooks", "USA", 15, 0.79), P("Arthur Lemaire", "FRA", 19, 0.77), P("Kenji Sato", "JPN", 23, 0.75), P("Daan Visser", "NED", 28, 0.73), P("Tomás Ruiz", "ARG", 34, 0.71)],
  wta: [P("Sofia Marchetti", "ITA", 3, 0.9), P("Elena Novak", "CZE", 6, 0.86), P("Claire Dubois", "FRA", 10, 0.82), P("Maya Thompson", "USA", 13, 0.8), P("Hana Kimura", "JPN", 17, 0.77), P("Laura Schmidt", "GER", 22, 0.75), P("Isabel Moreno", "ESP", 26, 0.73), P("Ella Jansen", "NED", 31, 0.71)],
  challenger: [P("Oliver Grant", "GBR", 96, 0.7), P("Marco Bellini", "ITA", 108, 0.68), P("Lukas Steiner", "AUT", 117, 0.67), P("Pablo Ortega", "ESP", 129, 0.65), P("Noah Fischer", "SUI", 141, 0.63), P("Hugo Martin", "FRA", 152, 0.62), P("Ryan Cole", "AUS", 166, 0.6), P("Felipe Costa", "BRA", 181, 0.58)],
  itf: [P("Chloe Bennett", "GBR", 268, 0.6), P("Nina Kowalska", "POL", 291, 0.58), P("Giulia Rossi", "ITA", 310, 0.57), P("Sara Lindqvist", "SWE", 334, 0.55), P("Mia Hoffmann", "GER", 352, 0.54), P("Lucía Navarro", "ESP", 377, 0.52), P("Emma Laurent", "BEL", 401, 0.51), P("Zoe Carter", "CAN", 426, 0.5)],
};
const TENNIS_VENUES: Record<string, { venue: string; city: string; surface: string }> = {
  atp: { venue: "Centre Court", city: "Doha", surface: "Hard (outdoor)" },
  wta: { venue: "Stadium 1", city: "Brisbane", surface: "Hard (outdoor)" },
  challenger: { venue: "Court Central", city: "Buenos Aires", surface: "Clay" },
  itf: { venue: "Court 2", city: "Antalya", surface: "Clay" },
};

/* ------------------------------ golf ------------------------------ */

const GOLF_PLAYERS: Record<string, PlayerDef[]> = {
  pga: [P("Cole Harrington", "USA", 1, 0.9), P("Liam Fitzgerald", "IRL", 2, 0.86), P("Anders Holm", "NOR", 3, 0.84), P("Jack Whitaker", "ENG", 4, 0.82), P("Ryo Tanaka", "JPN", 5, 0.8), P("Mason Reid", "AUS", 6, 0.78), P("Diego Salazar", "ESP", 7, 0.76)],
  dpwt: [P("Tom Ashford", "ENG", 1, 0.86), P("Erik Nyberg", "SWE", 2, 0.84), P("Pablo Serrano", "ESP", 3, 0.82), P("Callum Doyle", "IRL", 4, 0.8), P("Matteo Greco", "ITA", 5, 0.78), P("Lars Brekke", "NOR", 6, 0.76), P("Jules Moreau", "FRA", 7, 0.74)],
  lpga: [P("Grace Holloway", "USA", 1, 0.88), P("Yuna Mori", "JPN", 2, 0.86), P("Emma Lindgren", "SWE", 3, 0.83), P("Charlotte Hale", "ENG", 4, 0.8), P("Sofia Ricci", "ITA", 5, 0.78), P("Mia Becker", "GER", 6, 0.76), P("Ava Turner", "AUS", 7, 0.74)],
  kft: [P("Brady Collins", "USA", 1, 0.8), P("Nate Oduya", "USA", 2, 0.78), P("Finn Gallagher", "IRL", 3, 0.77), P("Kai Lindberg", "SWE", 4, 0.75), P("Sam Pritchard", "AUS", 5, 0.74), P("Theo Lambert", "FRA", 6, 0.72), P("Rhys Morgan", "ENG", 7, 0.71)],
};
const GOLF_EVENTS: Record<string, { name: string; course: string; location: string; par: number; yardage: number }[]> = {
  pga: [{ name: "Coral Bay Invitational", course: "Coral Bay Golf Club", location: "Nassau, Bahamas", par: 72, yardage: 7449 }, { name: "Desert Palms Classic", course: "Desert Palms Stadium Course", location: "Scottsdale, USA", par: 71, yardage: 7261 }],
  dpwt: [{ name: "Queensland Masters", course: "Royal Harbour Golf Club", location: "Brisbane, Australia", par: 71, yardage: 7212 }, { name: "Cape Coast Open", course: "Leopard Ridge Links", location: "Cape Town, South Africa", par: 72, yardage: 7398 }],
  lpga: [{ name: "Gulf Coast Championship", course: "Palm Ridge Country Club", location: "Naples, USA", par: 72, yardage: 6556 }, { name: "Pacific Shores Classic", course: "Kohala Bay Resort", location: "Hawaii, USA", par: 72, yardage: 6604 }],
  kft: [{ name: "Mesa Verde Championship", course: "Mesa Verde Golf Club", location: "Tucson, USA", par: 70, yardage: 7085 }, { name: "Bayou Classic", course: "Cypress Bend GC", location: "Louisiana, USA", par: 72, yardage: 7300 }],
};

/* --------------------------- competitions --------------------------- */

const md = (base: number) => (d: number) => `Matchday ${base + Math.floor((d + 3) / 3)}`;
const nbaRound = () => "Regular Season";
export const COMPETITIONS: Competition[] = [
  { id: "epl", sport: "football", name: "Premier League", short: "PL", country: "ENG", color: "#7B3FE4", round: md(14) },
  { id: "laliga", sport: "football", name: "La Liga", short: "LL", country: "ESP", color: "#EE4B2B", round: md(15) },
  { id: "seriea", sport: "football", name: "Serie A", short: "SA", country: "ITA", color: "#1E6FD9", round: md(14) },
  { id: "bundesliga", sport: "football", name: "Bundesliga", short: "BL", country: "GER", color: "#D20515", round: md(13) },
  { id: "ligue1", sport: "football", name: "Ligue 1", short: "L1", country: "FRA", color: "#091C3E", round: md(14) },
  { id: "eredivisie", sport: "football", name: "Eredivisie", short: "ED", country: "NED", color: "#E4002B", round: md(14) },
  { id: "facup", sport: "football", name: "FA Cup", short: "FAC", country: "ENG", color: "#1F4E9C", round: (d) => (d < 1 ? "Second Round" : "Second Round · Replays") },

  { id: "nba", sport: "basketball", name: "NBA", short: "NBA", country: "USA", color: "#1D428A", round: nbaRound },
  { id: "euroleague", sport: "basketball", name: "EuroLeague", short: "EL", country: "EUR", color: "#F05A22", round: (d) => `Round ${13 + Math.floor((d + 3) / 4)}` },
  { id: "ncaa", sport: "basketball", name: "NCAA Men's", short: "NCAA", country: "USA", color: "#2B6CB0", round: () => "Non-conference" },
  { id: "acb", sport: "basketball", name: "Liga ACB", short: "ACB", country: "ESP", color: "#E0601F", round: (d) => `Jornada ${10 + Math.floor((d + 3) / 4)}` },

  { id: "atp", sport: "tennis", name: "ATP Tour", short: "ATP", country: "EUR", color: "#0B5CAD", round: (d) => ["Round of 32", "Round of 32", "Round of 16", "Round of 16", "Quarter-final", "Semi-final", "Final", "Round of 32"][d + 3] },
  { id: "wta", sport: "tennis", name: "WTA Tour", short: "WTA", country: "EUR", color: "#7A2BB5", round: (d) => ["Round of 32", "Round of 16", "Round of 16", "Quarter-final", "Quarter-final", "Semi-final", "Final", "Round of 32"][d + 3] },
  { id: "challenger", sport: "tennis", name: "ATP Challenger", short: "CH", country: "ARG", color: "#2C7A7B", round: (d) => ["First Round", "First Round", "Second Round", "Second Round", "Quarter-final", "Semi-final", "Final", "First Round"][d + 3] },
  { id: "itf", sport: "tennis", name: "ITF World Tour", short: "ITF", country: "TUR", color: "#B7791F", round: (d) => ["First Round", "Second Round", "Second Round", "Quarter-final", "Semi-final", "Final", "First Round", "First Round"][d + 3] },

  { id: "pga", sport: "golf", name: "PGA Tour", short: "PGA", country: "USA", color: "#0B3D91", round: golfRound },
  { id: "dpwt", sport: "golf", name: "DP World Tour", short: "DPWT", country: "EUR", color: "#1A1A6E", round: golfRound },
  { id: "lpga", sport: "golf", name: "LPGA Tour", short: "LPGA", country: "USA", color: "#003F7F", round: golfRound },
  { id: "kft", sport: "golf", name: "Korn Ferry Tour", short: "KFT", country: "USA", color: "#3B5998", round: golfRound },
];
function golfRoundIndex(d: number) { return ((d + 3) % 4) + 1; }
function golfRound(d: number) { const r = golfRoundIndex(d); return r === 4 ? "Final Round" : `Round ${r}`; }

export const competitionById = (id: string) => COMPETITIONS.find((c) => c.id === id)!;
export const competitionsFor = (sport: SportId) => COMPETITIONS.filter((c) => c.sport === sport);

/* ----------------------------- shared builders ----------------------------- */

function makeForm(r: Rand, str: number, draws = true): FormResult[] {
  return Array.from({ length: 5 }, () => {
    const x = r();
    const w = 0.18 + str * 0.55;
    if (x < w) return "W";
    if (draws && x < w + 0.24) return "D";
    return "L";
  });
}

const DURATION: Record<SportId, number> = { football: 115, basketball: 140, tennis: 125, golf: 330 };
const TODAY_SLOTS = [-300, -175, -70, -30, 40, 95, 150, 210, 270, 330, 390];
const DAY_SLOTS = [12.5, 15, 17.5, 20, 21, 13.75, 18.5];

function kickoffFor(dayOffset: number, slotIdx: number, now: Date) {
  if (dayOffset === 0) {
    const t = new Date(now.getTime() + TODAY_SLOTS[slotIdx % TODAY_SLOTS.length] * 60000);
    t.setMinutes(Math.round(t.getMinutes() / 15) * 15, 0, 0);
    return t;
  }
  const d = dayStart(dayOffset, now);
  const h = DAY_SLOTS[slotIdx % DAY_SLOTS.length];
  d.setHours(Math.floor(h), Math.round((h % 1) * 60));
  return d;
}

function statusFor(sport: SportId, kickoff: Date, now: Date): Status {
  const end = kickoff.getTime() + DURATION[sport] * 60000;
  if (now.getTime() >= end) return "finished";
  if (now.getTime() >= kickoff.getTime()) return "live";
  return "upcoming";
}

function h2h(r: Rand, home: string, away: string, sh: number, sa: number, now: Date, kind: "football" | "basketball" | "tennis"): H2HMeeting[] {
  return Array.from({ length: 5 }, (_, i) => {
    const date = new Date(now);
    date.setMonth(date.getMonth() - (i * 7 + 3 + Math.floor(r() * 4)));
    const swap = i % 2 === 1;
    const [hn, an] = swap ? [away, home] : [home, away];
    const [hs, as] = swap ? [sa, sh] : [sh, sa];
    let a: number, b: number;
    if (kind === "football") { a = poissonSample(r, 0.9 + hs * 1.2); b = poissonSample(r, 0.7 + as * 1.1); }
    else if (kind === "basketball") { a = Math.round(100 + hs * 20 + r() * 14); b = Math.round(98 + as * 20 + r() * 14); if (a === b) a++; }
    else { const p = logistic((hs - as) * 8); a = r() < p ? 2 : r() < 0.5 ? 1 : 0; b = a === 2 ? (r() < 0.5 ? 0 : 1) : 2; }
    return { date: date.toISOString(), home: hn, away: an, score: `${a}–${b}`, winner: a > b ? "home" : a < b ? "away" : "draw" };
  });
}

/* ----------------------------- football fixture ----------------------------- */

const FORMATIONS: Record<string, number[]> = { "4-3-3": [4, 3, 3], "4-2-3-1": [4, 2, 3, 1], "3-4-2-1": [3, 4, 2, 1], "4-4-2": [4, 4, 2], "3-5-2": [3, 5, 2] };
const POS_LABEL = ["DEF", "MID", "MID", "FWD"];

function lineup(r: Rand, mirrored: boolean): Lineup {
  const formation = pick(r, Object.keys(FORMATIONS));
  const lines = FORMATIONS[formation];
  const players: LineupPlayer[] = [];
  const used = new Set<string>();
  const nm = () => { let n = playerName(r); while (used.has(n)) n = playerName(r); used.add(n); return n; };
  players.push({ name: nm(), num: 1, pos: "GK", x: mirrored ? 95 : 5, y: 50 });
  let num = 2;
  lines.forEach((count, li) => {
    const depth = 14 + (li * 30) / Math.max(1, lines.length - 1);
    for (let i = 0; i < count; i++) {
      const y = ((i + 1) * 100) / (count + 1);
      players.push({ name: nm(), num: num++, pos: li === lines.length - 1 ? "FWD" : POS_LABEL[Math.min(li, 2)], x: mirrored ? 100 - depth : depth, y });
    }
  });
  const absences: Absence[] = [];
  const n = Math.floor(r() * 3);
  const kinds: Absence["kind"][] = ["injury", "suspension", "doubtful"];
  const notes = { injury: ["Hamstring", "Knee ligament", "Ankle sprain", "Calf strain"], suspension: ["Yellow card accumulation", "Red card (1 match)"], doubtful: ["Late fitness test", "Illness", "Minor knock"] };
  for (let i = 0; i < n; i++) { const k = pick(r, kinds); absences.push({ name: nm(), kind: k, note: pick(r, notes[k]) }); }
  return { coach: pick(r, COACHES), formation, players, absences };
}

function standingsTable(pool: TeamDef[], ids: string[], matchday: number, cup: boolean): StandingRow[] | undefined {
  if (cup) return undefined;
  const played = Math.max(1, matchday - 1);
  const sorted = [...pool].sort((a, b) => a.pos - b.pos);
  const keep = new Set<number>();
  sorted.forEach((t, i) => { if (ids.includes(t.short)) { keep.add(i - 1); keep.add(i); keep.add(i + 1); } });
  return sorted
    .filter((_, i) => keep.has(i))
    .map((t) => {
      const pts = Math.max(4, Math.round(played * 2.45 - (t.pos - 1) * 1.5));
      const d = 2 + (t.pos % 4);
      const w = Math.max(0, Math.round((pts - d) / 3));
      const l = Math.max(0, played - w - d);
      const gf = 8 + w * 2 + d;
      const ga = 6 + l * 2 + Math.round(d / 2);
      const tag: StandingRow["tag"] = t.pos <= 4 ? "UCL" : t.pos === 5 ? "UEL" : t.pos === 6 ? "UECL" : t.pos >= 18 ? "REL" : undefined;
      return { pos: t.pos, team: t.name, short: t.short, color: t.color, p: w + d + l, w, d, l, gf, ga, pts: w * 3 + d, tag, highlight: ids.includes(t.short) };
    });
}

function footballFixture(comp: Competition, h: TeamDef, a: TeamDef, kickoff: Date, now: Date, dayOffset: number, seed: number): MatchFixture {
  const r = rng(seed);
  const status = statusFor("football", kickoff, now);
  const diff = h.str - a.str;
  const lh = clamp(1.42 + 2.1 * diff + 0.12, 0.35, 3.3);
  const la = clamp(1.12 - 1.8 * diff, 0.3, 3.0);
  let pH = 0, pD = 0, pA = 0, over = 0, btts = 0;
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    const p = poissonP(i, lh) * poissonP(j, la);
    if (i > j) pH += p; else if (i === j) pD += p; else pA += p;
    if (i + j > 2) over += p;
    if (i > 0 && j > 0) btts += p;
  }
  const best = Math.max(pH, pD, pA);
  let tag: string, tagP: number;
  if (best < 0.43 && btts > 0.56) { tag = "BTTS"; tagP = btts; }
  else if (best < 0.43 && over > 0.56) { tag = "Over 2.5"; tagP = over; }
  else if (best === pH) { tag = "Home Win"; tagP = pH; }
  else if (best === pA) { tag = "Away Win"; tagP = pA; }
  else { tag = "Draw"; tagP = pD; }

  let sh = Math.round(lh), sa = Math.round(la);
  const winner = pH >= pA ? "H" : "A";
  if (tag === "Home Win" && sh <= sa) sh = sa + 1;
  if (tag === "Away Win" && sa <= sh) sa = sh + 1;
  if (tag === "Draw") { const m = Math.round((lh + la) / 2); sh = m; sa = m; }
  if (tag === "BTTS") { sh = Math.max(1, sh); sa = Math.max(1, sa); if (sh === sa) { if (winner === "H") sh++; else sa++; } }
  if (tag === "Over 2.5" && sh + sa < 3) { if (winner === "H") sh = Math.max(sh, 3 - sa); else sa = Math.max(sa, 3 - sh); }

  const hForm = makeForm(r, h.str), aForm = makeForm(r, a.str);
  const home: Side = { id: `${comp.id}-${h.short}`, name: h.name, short: h.short, color: h.color, position: h.pos, form: hForm };
  const away: Side = { id: `${comp.id}-${a.short}`, name: a.name, short: a.short, color: a.color, position: a.pos, form: aForm };

  let result: [number, number] | undefined, liveScore: [number, number] | undefined, correct: boolean | undefined, minute: string | undefined;
  if (status === "finished") {
    result = [poissonSample(r, lh), poissonSample(r, la)];
    const [x, y] = result;
    correct = tag === "Home Win" ? x > y : tag === "Away Win" ? y > x : tag === "Draw" ? x === y : tag === "BTTS" ? x > 0 && y > 0 : x + y > 2;
  } else if (status === "live") {
    const elapsed = Math.min(90, Math.max(1, Math.round((now.getTime() - kickoff.getTime()) / 60000) - (now.getTime() - kickoff.getTime() > 47 * 60000 ? 15 : 0)));
    minute = elapsed >= 45 && elapsed < 47 && now.getTime() - kickoff.getTime() < 62 * 60000 ? "HT" : `${elapsed}'`;
    liveScore = [poissonSample(r, (lh * elapsed) / 90), poissonSample(r, (la * elapsed) / 90)];
  }

  const outcome = best === pH ? "H" : best === pA ? "A" : "D";
  const analysis = footballCommentary({
    id: `fb-${comp.id}-${dayOffset}-${h.short}-${a.short}`, league: comp.name, tableSize: LEAGUE_SIZE[comp.id],
    home: { name: h.name, form: hForm, pos: h.pos }, away: { name: a.name, form: aForm, pos: a.pos },
    pick: outcome, pHome: pH, pDraw: pD, pAway: pA, pOver: over,
  }) + (tag === "BTTS" ? " I'd expect both sides to score." : tag === "Over 2.5" ? " Three or more goals looks the likeliest way this plays out." : "");

  const markets: MarketGroup[] = [
    { title: "Match Result (1X2)", rows: [{ label: `${h.short} win`, pct: pct(pH) }, { label: "Draw", pct: pct(pD) }, { label: `${a.short} win`, pct: pct(pA) }] },
    { title: "Double Chance", rows: [{ label: `${h.short} or Draw`, pct: pct(pH + pD) }, { label: `Draw or ${a.short}`, pct: pct(pD + pA) }, { label: `${h.short} or ${a.short}`, pct: pct(pH + pA) }] },
    { title: "Over / Under 2.5", rows: [{ label: "Over 2.5", pct: pct(over) }, { label: "Under 2.5", pct: 100 - pct(over) }] },
    { title: "Both Teams to Score", rows: [{ label: "Yes", pct: pct(btts) }, { label: "No", pct: 100 - pct(btts) }] },
  ];
  const pool = FOOTBALL_TEAMS[comp.id];
  const mdNum = parseInt(comp.round(dayOffset).replace(/\D/g, "")) || 15;

  return {
    kind: "match", id: `fb-${comp.id}-${dayOffset}-${h.short}-${a.short}`, sport: "football", competitionId: comp.id, round: comp.round(dayOffset),
    kickoff: kickoff.toISOString(), status, minute, home, away, liveScore, result, correct,
    prediction: { score: [sh, sa], tag, confidence: confidenceOf(tagP), confidencePct: pct(tagP), analysis },
    markets,
    standings: standingsTable(pool, [h.short, a.short], mdNum, comp.id === "facup"),
    lineups: { home: lineup(r, false), away: lineup(r, true) },
    info: { venue: h.venue, city: h.city, referee: pick(r, REFEREES), h2h: h2h(r, h.name, a.name, h.str, a.str, now, "football") },
  };
}

/* ----------------------------- basketball fixture ----------------------------- */

const BASE_PTS: Record<string, number> = { nba: 112, euroleague: 81, ncaa: 72, acb: 83 };

function basketballFixture(comp: Competition, h: TeamDef, a: TeamDef, kickoff: Date, now: Date, dayOffset: number, seed: number): MatchFixture {
  const r = rng(seed);
  const status = statusFor("basketball", kickoff, now);
  const base = BASE_PTS[comp.id];
  const margin = (h.str - a.str) * 40 + 2.6;
  const hp = Math.round(base + margin / 2 + (r() - 0.5) * 4);
  const ap = Math.round(base - margin / 2 + (r() - 0.5) * 4);
  const [sh, sa] = hp === ap ? [hp + 1, ap] : [hp, ap];
  const pHome = logistic(margin / 5.8);
  const homeFav = pHome >= 0.5;
  const tagP = homeFav ? pHome : 1 - pHome;
  const spreadVal = Math.round(Math.abs(margin) * 2) / 2 || 1.5;
  const total = Math.round((sh + sa) * 2) / 2 - 0.5;
  const overPct = clamp(Math.round(48 + (r() - 0.5) * 18), 36, 64);
  const spreadPct = clamp(Math.round(50 + (r() - 0.5) * 16), 40, 62);
  const quarters: [number, number][] = [0.255, 0.25, 0.245, 0.25].map((f) => [Math.round(sh * f + (r() - 0.5) * 3), Math.round(sa * f + (r() - 0.5) * 3)]);
  const recW = (t: TeamDef) => Math.round(4 + t.str * 14 + r() * 3);
  const hw = recW(h), aw = recW(a);
  const games = 22;
  const home: Side = { id: `${comp.id}-${h.short}`, name: h.name, short: h.short, color: h.color, position: h.pos, record: `${hw}-${games - hw}`, form: makeForm(r, h.str, false) };
  const away: Side = { id: `${comp.id}-${a.short}`, name: a.name, short: a.short, color: a.color, position: a.pos, record: `${aw}-${games - aw}`, form: makeForm(r, a.str, false) };

  let result: [number, number] | undefined, liveScore: [number, number] | undefined, correct: boolean | undefined, minute: string | undefined;
  if (status === "finished") {
    let x = Math.round(sh + (r() - 0.5) * 22);
    const y = Math.round(sa + (r() - 0.5) * 22);
    if (x === y) x += 2;
    result = [x, y];
    correct = homeFav ? x > y : y > x;
  } else if (status === "live") {
    const frac = clamp((now.getTime() - kickoff.getTime()) / (DURATION.basketball * 60000), 0.05, 0.95);
    const q = Math.min(4, Math.floor(frac * 4) + 1);
    minute = `Q${q} ${String(Math.floor(12 - ((frac * 4) % 1) * 12)).padStart(2, "0")}:${String(Math.floor(r() * 60)).padStart(2, "0")}`;
    liveScore = [Math.round(sh * frac + (r() - 0.5) * 8), Math.round(sa * frac + (r() - 0.5) * 8)];
  }
  const keyPlayers: KeyPlayer[] = [h, a].flatMap((t) => [0, 1].map(() => ({ name: playerName(r), team: t.short, pts: Math.round(base / 5 + r() * 12), reb: Math.round(3 + r() * 8), ast: Math.round(2 + r() * 7) })));
  const injuries: Absence[] = [h, a].flatMap((t) => (r() < 0.6 ? [{ name: `${playerName(r)} (${t.short})`, kind: (r() < 0.5 ? "injury" : "doubtful") as Absence["kind"], note: pick(r, ["Ankle", "Knee soreness", "Back spasms", "Illness", "Hamstring"]) }] : []));
  const fav = homeFav ? h : a;
  const standings: StandingRow[] = [h, a].sort((x, y) => x.pos - y.pos).map((t) => {
    const w = t === h ? hw : aw;
    return { pos: t.pos, team: t.name, short: t.short, color: t.color, p: games, w, d: 0, l: games - w, gf: Math.round(base + t.str * 8), ga: Math.round(base - t.str * 4 + 4), pts: Math.round((w / games) * 1000), highlight: true };
  });

  return {
    kind: "match", id: `bb-${comp.id}-${dayOffset}-${h.short}-${a.short}`, sport: "basketball", competitionId: comp.id, round: comp.round(dayOffset),
    kickoff: kickoff.toISOString(), status, minute, home, away, liveScore, result, correct,
    prediction: {
      score: [sh, sa], tag: homeFav ? "Home Win" : "Away Win", confidence: confidenceOf(tagP), confidencePct: pct(tagP),
      analysis: basketballCommentary({
        id: `bb-${comp.id}-${dayOffset}-${h.short}-${a.short}`, pHome, leagueSize: LEAGUE_SIZE[comp.id],
        home: { name: h.name, record: home.record, rank: h.pos, form: home.form }, away: { name: a.name, record: away.record, rank: a.pos, form: away.form },
      }),
    },
    markets: [
      { title: "Moneyline (win probability)", rows: [{ label: `${h.short} win`, pct: pct(pHome) }, { label: `${a.short} win`, pct: 100 - pct(pHome) }] },
      { title: `Spread (${fav.short} −${spreadVal})`, rows: [{ label: `${fav.short} covers`, pct: spreadPct }, { label: `${fav === h ? a.short : h.short} covers`, pct: 100 - spreadPct }] },
      { title: `Total points (${total})`, rows: [{ label: `Over ${total}`, pct: overPct }, { label: `Under ${total}`, pct: 100 - overPct }] },
    ],
    standings,
    info: { venue: h.venue, city: h.city, referee: `${pick(r, REFEREES)}, ${pick(r, REFEREES)}`, h2h: h2h(r, h.name, a.name, h.str, a.str, now, "basketball") },
    basketball: { spread: `${fav.short} −${spreadVal}`, spreadPct, total, overPct, quarters, keyPlayers, injuries },
  };
}

/* ----------------------------- tennis fixture ----------------------------- */

function tennisFixture(comp: Competition, h: PlayerDef, a: PlayerDef, kickoff: Date, now: Date, dayOffset: number, seed: number): MatchFixture {
  const r = rng(seed);
  const status = statusFor("tennis", kickoff, now);
  const p = clamp(logistic((h.str - a.str) * 9 + (r() - 0.5) * 0.3), 0.12, 0.88);
  const homeFav = p >= 0.5;
  const fp = homeFav ? p : 1 - p;
  const straight = fp > 0.66;
  const score: [number, number] = homeFav ? (straight ? [2, 0] : [2, 1]) : straight ? [0, 2] : [1, 2];
  const v = TENNIS_VENUES[comp.id];
  const side = (pl: PlayerDef): Side => ({ id: `${comp.id}-${pl.name}`, name: pl.name, short: surname(pl.name).slice(0, 3).toUpperCase(), color: "#334155", flag: pl.flag, position: pl.rank, form: makeForm(r, pl.str, false) });
  const fav = homeFav ? h : a;

  let result: [number, number] | undefined, liveScore: [number, number] | undefined, correct: boolean | undefined, minute: string | undefined;
  if (status === "finished") {
    const homeWon = r() < p;
    result = homeWon ? (r() < 0.55 ? [2, 0] : [2, 1]) : r() < 0.55 ? [0, 2] : [1, 2];
    correct = homeWon === homeFav;
  } else if (status === "live") {
    const s1 = r() < p;
    liveScore = s1 ? [1, 0] : [0, 1];
    minute = `Set 2 · ${Math.floor(r() * 5)}–${Math.floor(r() * 5)}`;
  }
  const stat = (base: number, spread: number, str: number) => Math.round(base + str * spread + (r() - 0.5) * 4);
  const hw = Math.floor(r() * 4), aw = Math.floor(r() * 3);
  const stats = [
    { label: "1st serve in", home: stat(56, 14, h.str), away: stat(56, 14, a.str), unit: "%" },
    { label: "1st serve pts won", home: stat(64, 14, h.str), away: stat(64, 14, a.str), unit: "%" },
    { label: "Aces per match", home: Math.round(3 + h.str * 6 + r() * 3), away: Math.round(3 + a.str * 6 + r() * 3) },
    { label: "Break points saved", home: stat(54, 14, h.str), away: stat(54, 14, a.str), unit: "%" },
    { label: "Return pts won", home: stat(32, 10, h.str), away: stat(32, 10, a.str), unit: "%" },
  ];
  const sides = { h: side(h), a: side(a) };
  return {
    kind: "match", id: `tn-${comp.id}-${dayOffset}-${surname(h.name)}-${surname(a.name)}`, sport: "tennis", competitionId: comp.id, round: comp.round(dayOffset),
    kickoff: kickoff.toISOString(), status, minute, home: sides.h, away: sides.a, liveScore, result, correct,
    prediction: {
      score, tag: `${surname(fav.name)} to win`, confidence: confidenceOf(fp), confidencePct: pct(fp),
      analysis: tennisCommentary({
        id: `tn-${comp.id}-${dayOffset}-${surname(h.name)}-${surname(a.name)}`, surface: v.surface, p: fp, straightSets: straight,
        fav: { name: fav.name, rank: fav.rank, form: (homeFav ? sides.h : sides.a).form }, other: { name: (homeFav ? a : h).name, rank: (homeFav ? a : h).rank, form: (homeFav ? sides.a : sides.h).form },
        stats: stats.map((st) => ({ label: st.label, fav: homeFav ? st.home : st.away, other: homeFav ? st.away : st.home })),
        h2h: homeFav ? [hw, aw] : [aw, hw],
      }),
    },
    markets: [
      { title: "Match winner", rows: [{ label: surname(h.name), pct: pct(p) }, { label: surname(a.name), pct: 100 - pct(p) }] },
      { title: "Total sets", rows: [{ label: "Over 2.5 sets", pct: pct(1 - Math.abs(p - 0.5) * 1.3 - 0.18) }, { label: "Under 2.5 sets", pct: 100 - pct(1 - Math.abs(p - 0.5) * 1.3 - 0.18) }] },
      { title: "First set winner", rows: [{ label: surname(h.name), pct: pct(0.5 + (p - 0.5) * 0.7) }, { label: surname(a.name), pct: 100 - pct(0.5 + (p - 0.5) * 0.7) }] },
    ],
    info: { venue: v.venue, city: v.city, referee: `Chair umpire: ${pick(r, REFEREES)}`, surface: v.surface, h2h: h2h(r, h.name, a.name, h.str, a.str, now, "tennis") },
    tennis: {
      surface: v.surface, bestOf: 3, h2hRecord: [hw, aw],
      stats,
    },
  };
}

/* ----------------------------- golf event ----------------------------- */

function golfEvent(comp: Competition, dayOffset: number, now: Date, seed: number): GolfEvent {
  const r = rng(seed);
  const block = dayOffset <= 0 ? 0 : 1;
  const ev = GOLF_EVENTS[comp.id][block];
  const roundIdx = golfRoundIndex(dayOffset);
  const kickoff = dayStart(dayOffset, now); kickoff.setHours(7, 40);
  const status: Status = dayOffset < 0 ? "finished" : dayOffset > 0 ? "upcoming" : "live";
  const players = shuffle(rng(hash(comp.id + block)), GOLF_PLAYERS[comp.id]).slice(0, 5)
    .sort((x, y) => y.str - x.str);
  const raw = players.map((pl) => Math.exp(pl.str * 9 + (r() - 0.5) * 0.6));
  const sum = raw.reduce((s, x) => s + x, 0) * 1.55; // field beyond the top 5 holds the rest
  const played = roundIdx - (status === "upcoming" ? 1 : 0);
  const order = raw.map((x, i) => [x, i] as const).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
  // scores by projected rank: leader first, then 0-1 shots back per place (ties allowed)
  const rankScore: number[] = [-Math.round(played * 4.3)];
  for (let k = 1; k < 5; k++) rankScore.push(rankScore[k - 1] + (r() < 0.4 ? 0 : 1));
  const lb: GolfPlayer[] = players.map((pl, i) => ({
    name: pl.name, flag: pl.flag,
    score: played ? rankScore[order.indexOf(i)] : 0,
    thru: status === "live" ? (i < 2 ? String(9 + Math.floor(r() * 9)) : "F") : status === "finished" ? "F" : "—",
    winPct: Math.round((raw[i] / sum) * 1000) / 10,
    sg: { ott: +(0.2 + r() * 1.2).toFixed(2), app: +(0.3 + r() * 1.5).toFixed(2), arg: +(r() * 0.8 - 0.1).toFixed(2), putt: +(r() * 1.4 - 0.3).toFixed(2) },
  })).sort((x, y) => x.score - y.score || y.winPct - x.winPct);
  const top = [...lb].sort((x, y) => y.winPct - x.winPct)[0];
  return {
    kind: "tournament", id: `gf-${comp.id}-${dayOffset}`, sport: "golf", competitionId: comp.id, name: ev.name, round: comp.round(dayOffset),
    kickoff: kickoff.toISOString(), status, course: ev.course, location: ev.location, par: ev.par, yardage: ev.yardage,
    leaderboard: lb,
    prediction: {
      score: [lb[0].score - Math.round((4 - played) * 4.3) - (status === "live" ? 1 : 0), 0], tag: `Winner: ${top.name}`, confidence: confidenceOf(top.winPct / 100 + 0.2), confidencePct: Math.round(top.winPct),
      analysis: golfCommentary({
        id: `gf-${comp.id}-${dayOffset}`, event: ev.name, course: ev.course, status, women: comp.id === "lpga",
        pick: { name: top.name, winPct: top.winPct, score: top.score, sg: top.sg }, leader: { name: lb[0].name, score: lb[0].score },
        field: lb.filter((pl) => pl !== top).map((pl) => pl.sg),
      }),
    },
    sgHighlights: [
      `${lb[0].name} ranks 1st in the field for SG: Approach this week (+${lb[0].sg.app} per round).`,
      `${lb[1].name} has gained +${lb[1].sg.putt > 0 ? lb[1].sg.putt : 0.42} strokes per round putting on bentgrass greens this season.`,
      `${lb[2].name} hits ${62 + Math.floor(r() * 12)}% of fairways: the best driving accuracy among the top 5.`,
    ],
  };
}

/* ----------------------------- public API ----------------------------- */

const TODAY_COUNTS: Record<string, number> = { epl: 4, laliga: 3, seriea: 3, bundesliga: 2, facup: 3, nba: 4, euroleague: 2, ncaa: 3, acb: 2, atp: 4, wta: 3, challenger: 2, itf: 2 };

export function getFixtures(sport: SportId, dayOffset: number, now: Date): Fixture[] {
  const comps = competitionsFor(sport);
  const out: Fixture[] = [];
  const dayKey = dayStart(dayOffset, now).toDateString();
  comps.forEach((comp, ci) => {
    const seed = hash(`${comp.id}|${dayKey}`);
    const r = rng(seed);
    if (sport === "golf") { out.push(golfEvent(comp, dayOffset, now, seed)); return; }
    const count = dayOffset === 0 ? TODAY_COUNTS[comp.id] : 1 + Math.floor(r() * 3);
    if (sport === "tennis") {
      const pl = shuffle(r, TENNIS_PLAYERS[comp.id]);
      for (let i = 0; i < count; i++) out.push(tennisFixture(comp, pl[i * 2], pl[i * 2 + 1], kickoffFor(dayOffset, ci * 2 + i, now), now, dayOffset, seed + i));
      return;
    }
    const pool = sport === "football" ? FOOTBALL_TEAMS[comp.id] : BASKETBALL_TEAMS[comp.id];
    if (!pool) return; // competition only covered by live data
    const teams = shuffle(r, pool);
    for (let i = 0; i < count && i * 2 + 1 < teams.length; i++) {
      const ko = kickoffFor(dayOffset, ci * 2 + i, now);
      out.push(sport === "football" ? footballFixture(comp, teams[i * 2], teams[i * 2 + 1], ko, now, dayOffset, seed + i) : basketballFixture(comp, teams[i * 2], teams[i * 2 + 1], ko, now, dayOffset, seed + i));
    }
  });
  return out.map((f) => (f.kind === "match" ? { ...f, source: "sample" as const } : f)).sort((x, y) => x.kickoff.localeCompare(y.kickoff));
}

export function todayEventCount(sport: SportId, now: Date) { return getFixtures(sport, 0, now).length; }

/** The fixture shown tilted in the hero. Fixed teams, kick-off tonight at 20:00 local. */
export function getHeroFixture(now: Date): MatchFixture {
  const pool = FOOTBALL_TEAMS.epl;
  const ko = dayStart(0, now); ko.setHours(20, 0);
  const f = footballFixture(competitionById("epl"), pool[0], pool[3], ko, new Date(Math.min(now.getTime(), ko.getTime() - 60000)), 0, 4242);
  return f;
}

export function getTipOfTheDay(now: Date): Fixture {
  const all = (["football", "basketball", "tennis"] as SportId[]).flatMap((s) => getFixtures(s, 0, now));
  const upcoming = all.filter((f) => f.status === "upcoming");
  return [...(upcoming.length ? upcoming : all)].sort((a, b) => b.prediction.confidencePct - a.prediction.confidencePct)[0];
}

/** 30-day hit rate by sport (illustrative). Golf = top-5 finish predictions. */
export const ACCURACY_30D: { sport: SportId; label: string; pct: number; n: number }[] = [
  { sport: "football", label: "Football", pct: 61, n: 412 },
  { sport: "basketball", label: "Basketball", pct: 66, n: 288 },
  { sport: "golf", label: "Golf (top 5)", pct: 44, n: 96 },
  { sport: "tennis", label: "Tennis", pct: 69, n: 334 },
];
export const OVERALL_ACCURACY = 63;

export const RECENT_RESULTS: { sport: SportId; match: string; pick: string; hit: boolean }[] = [
  { sport: "football", match: "Inter 2–0 Lazio", pick: "Home Win", hit: true },
  { sport: "basketball", match: "Celtics 118–109 Bucks", pick: "BOS win", hit: true },
  { sport: "tennis", match: "Weber 1–2 Brooks", pick: "Weber to win", hit: false },
  { sport: "football", match: "Barcelona 3–2 Betis", pick: "Over 2.5", hit: true },
  { sport: "football", match: "Leipzig 1–1 Frankfurt", pick: "Home Win", hit: false },
  { sport: "golf", match: "Queensland Masters R3", pick: "Ashford top 5", hit: true },
];
