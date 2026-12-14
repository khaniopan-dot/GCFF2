import type { Confederation, DomesticCupConfig, GoalType, LeagueEntry, TacticalProfile } from '../types/gcff';

export const SIM_VERSION = '2.0';
export const MATCH_MINUTES = 90;
export const EXTRA_TIME_MINUTES = 120;
export const MAX_SUBSTITUTIONS = 5;

export const HOME_SHOT_BOOST = 1.03;
export const HOME_XG_BOOST = 1.015;
export const HOME_POSSESSION = 0.5;
export const SHOT_BASE = 11.2;
export const SHOT_ATT_SLOPE = 0.05;
export const SHOT_MID_SLOPE = 0.008;
export const SHOT_NOISE = 2.6;
export const POSSESSION_SLOPE = 1.2;
export const ET_SHOT_SCALE = 0.28;
export const ET_XG_FATIGUE = 0.93;
export const XG_BASE = 0.075;
export const XG_DEF_SLOPE = 0.0018;
export const DEF_SHIELD_COEF = 1.0;
export const ATT_SLOT_COEF = 0.7;
export const MID_SLOT_COEF = 0.5;

export const NEWGEN_POT_BASE = 65.5;
export const NEWGEN_POT_REP = 2.25;
export const NEWGEN_POT_ACADEMY = 5.2;
export const NEWGEN_POT_SIGMA = 4.5;
export const NEWGEN_WONDERKID_CHANCE = 0.012;
export const MAX_GENERATIONAL_PLAYERS = 4;

export const LEAGUE_NATION_MAP: Record<string, string> = {
  RPL: 'Italy',
  EPL: 'England',
  EFL: 'Saudi Arabia',
  GNL: 'Germany',
  FNL: 'France',
  SFD: 'Spain',
  RPL2: 'Italy',
  EPL2: 'England',
  EFL2: 'Saudi Arabia',
  GNL2: 'Germany',
  FNL2: 'France',
  SFD2: 'Spain',
};

export const LEAGUE_TIERS: Record<string, 1 | 2> = {
  RPL: 1,
  EPL: 1,
  EFL: 1,
  GNL: 1,
  FNL: 1,
  SFD: 1,
  RPL2: 2,
  EPL2: 2,
  EFL2: 2,
  GNL2: 2,
  FNL2: 2,
  SFD2: 2,
};

export const TIER1_TO_TIER2_MAP: Record<string, string> = {
  RPL: 'RPL2',
  EPL: 'EPL2',
  EFL: 'EFL2',
  GNL: 'GNL2',
  FNL: 'FNL2',
  SFD: 'SFD2',
};

export const TIER2_TO_TIER1_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(TIER1_TO_TIER2_MAP).map(([t1, t2]) => [t2, t1])
);

export const LEAGUE_PAIR_MAP: Record<string, string> = {
  ...TIER1_TO_TIER2_MAP,
  ...TIER2_TO_TIER1_MAP,
};

export const NATION_LEAGUE_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(LEAGUE_NATION_MAP)
    .filter(([lg]) => (LEAGUE_TIERS[lg] ?? 1) === 1)
    .map(([lg, nation]) => [nation, lg])
);

export const LEAGUE_HOME_NAT: Record<string, string> = { ...LEAGUE_NATION_MAP };

export const LEAGUE_REPUTATIONS: Record<string, number> = {
  EFL: 4.7,
  EPL: 4.8,
  SFD: 4.6,
  GNL: 4.4,
  RPL: 4.3,
  FNL: 4.1,
  EFL2: 2.7,
  EPL2: 2.8,
  SFD2: 2.6,
  GNL2: 2.5,
  RPL2: 2.4,
  FNL2: 2.3,
};

export const LEAGUE_WEALTH_TIERS: Record<string, number> = {
  EFL: 1.5,
  EPL: 1.3,
  SFD: 1.18,
  GNL: 1.12,
  RPL: 1.06,
  FNL: 1.0,
  EFL2: 0.56,
  EPL2: 0.52,
  SFD2: 0.47,
  GNL2: 0.45,
  RPL2: 0.43,
  FNL2: 0.41,
};

export function getLeagueTier(
  lgCode?: string | null,
  leagueEntry?: { tier?: number } | null
): 1 | 2 {
  if (leagueEntry?.tier === 2) return 2;
  if (leagueEntry?.tier === 1) return 1;
  if (lgCode && LEAGUE_TIERS[lgCode]) return LEAGUE_TIERS[lgCode];
  if (lgCode && lgCode.endsWith('2')) return 2;
  return 1;
}

export function isTier2League(
  lgCode?: string | null,
  leagueEntry?: { tier?: number } | null
): boolean {
  return getLeagueTier(lgCode, leagueEntry) === 2;
}

export function getPairedLeague(
  lgCode: string,
  leagueEntry?: { paired_league?: string } | null
): string | undefined {
  if (leagueEntry?.paired_league) return leagueEntry.paired_league;
  return LEAGUE_PAIR_MAP[lgCode];
}

export function getLeagueReputation(
  lgCode?: string | null,
  leagueEntry?: { reputation?: number; tier?: number } | null
): number {
  if (leagueEntry?.reputation !== undefined) return leagueEntry.reputation;
  if (lgCode && LEAGUE_REPUTATIONS[lgCode] !== undefined) return LEAGUE_REPUTATIONS[lgCode];
  return getLeagueTier(lgCode, leagueEntry) === 2 ? 2.5 : 4.4;
}

export function getLeagueWealthTier(
  lgCode?: string | null,
  leagueEntry?: { tier?: number } | null
): number {
  if (lgCode && LEAGUE_WEALTH_TIERS[lgCode] !== undefined) {
    return LEAGUE_WEALTH_TIERS[lgCode];
  }
  if (getLeagueTier(lgCode, leagueEntry) === 2) return 0.45;
  return 1.05;
}

// Base ($M) domestic finishing position prize pool before league wealth multiplier (1st..16th)
export const LEAGUE_POS_BASE_PRIZE_MLN: number[] = [
  44, 37, 32, 27, 23, 20, 17.5, 15.5, 13.5, 12, 10.5, 9.2, 8.0, 7.0, 6.0, 5.0,
];

export interface NationSpec {
  name: string;
  code: string;
  confederation: Confederation;
  domesticLeague?: string;
  colors: { primary: string; secondary: string };
  initialPoints: number;
  defaultStyle: string;
  genWeight: number;
  firstNames: string[];
  lastNames: string[];
}

export const NATIONAL_TEAMS_32: NationSpec[] = [
  // ================= EUROPE (14) =================
  {
    name: 'France',
    code: 'FRA',
    confederation: 'Europe',
    domesticLeague: 'FNL',
    colors: { primary: '#002395', secondary: '#ED2939' },
    initialPoints: 1845,
    defaultStyle: 'Counter-Attack',
    genWeight: 10,
    firstNames: [
      'Kylian', 'Antoine', 'Ousmane', 'Aurélien', 'Eduardo', 'Théo', 'Jules', 'Ibrahima', 'Lucas', 'Bastien',
      'Clément', 'Rémy', 'Mathis', 'Damien', 'Randal', 'Adrien', 'Olivier', 'Marcus', 'Baptiste', 'Dorian',
      'Florian', 'Gaël', 'Hugo', 'Julien', 'Killian', 'Loïc', 'Maxime', 'Nathan', 'Pierre', 'Quentin',
      'Romain', 'Sébastien', 'Thomas', 'Valentin', 'Yanis', 'Alexis', 'Benoît', 'Corentin', 'Émilien', 'Fabien',
      'Guillaume', 'Léo', 'Malo', 'Noé', 'Sacha',
    ],
    lastNames: [
      'Mbappé', 'Griezmann', 'Dembélé', 'Tchouaméni', 'Camavinga', 'Hernández', 'Koundé', 'Konaté', 'Fontaine', 'Bouchard',
      'Moreau', 'Delacroix', 'Beaumont', 'Laurent', 'Garnier', 'Bernard', 'Valmont', 'Rabiot', 'Lefèvre', 'Chevalier',
      'Marchand', 'Mercier', 'Perrin', 'Rousseau', 'Gauthier', 'Fournier', 'Girard', 'Bonnet', 'Dupont', 'Lambert',
      'Faure', 'Andre', 'Blanc', 'Guerin', 'Boyer', 'Riviere', 'Lucas', 'Brunet', 'Schmitt', 'Lemoine',
      'Picard', 'Renaud', 'Vidal', 'Caron', 'Delmas',
    ],
  },
  {
    name: 'Spain',
    code: 'ESP',
    confederation: 'Europe',
    domesticLeague: 'SFD',
    colors: { primary: '#AA151B', secondary: '#F1BF00' },
    initialPoints: 1835,
    defaultStyle: 'Tiki-Taka',
    genWeight: 10,
    firstNames: [
      'Lamine', 'Pedri', 'Gavi', 'Rodri', 'Dani', 'Álvaro', 'Ferran', 'Nico', 'Mikel', 'Unai',
      'Pablo', 'Carlos', 'Javier', 'Andrés', 'Alejandro', 'Sergio', 'Marc', 'Iñaki', 'Adrián', 'Álex',
      'Asier', 'Borja', 'Bruno', 'César', 'Diego', 'Eduardo', 'Enrique', 'Fabián', 'Gonzalo', 'Héctor',
      'Hugo', 'Iker', 'Iván', 'Jaime', 'Jorge', 'José', 'Juan', 'Marcos', 'Martín', 'Mateo',
      'Óscar', 'Pau', 'Raúl', 'Rubén', 'Yeremy',
    ],
    lastNames: [
      'Yamal', 'González', 'Hernández', 'Olmo', 'Morata', 'Torres', 'Williams', 'Merino', 'Navarro', 'Ruiz',
      'Sánchez', 'Gómez', 'Castro', 'Vega', 'Fuentes', 'Reyes', 'Carvajal', 'Cucurella', 'Alonso', 'Blanco',
      'Caballero', 'Calvo', 'Cano', 'Carmona', 'Cortés', 'Delgado', 'Díaz', 'Domínguez', 'Fernández', 'Flores',
      'Gallego', 'García', 'Gil', 'Guerrero', 'Gutiérrez', 'Iglesias', 'Jiménez', 'León', 'López', 'Lozano',
      'Marín', 'Méndez', 'Molina', 'Moreno', 'Ortega',
    ],
  },
  {
    name: 'England',
    code: 'ENG',
    confederation: 'Europe',
    domesticLeague: 'EPL',
    colors: { primary: '#F8FAFC', secondary: '#002366' },
    initialPoints: 1820,
    defaultStyle: 'High Press',
    genWeight: 10,
    firstNames: [
      'Jude', 'Harry', 'Bukayo', 'Phil', 'Declan', 'Cole', 'Trent', 'John', 'Jordan', 'Kyle',
      'Liam', 'Noah', 'Callum', 'Kieran', 'Ethan', 'Marcus', 'Mason', 'Oliver', 'Alfie', 'Archie',
      'Arthur', 'Benjamin', 'Charlie', 'Conor', 'Daniel', 'Dylan', 'Edward', 'Elliot', 'Finn', 'Freddie',
      'George', 'Harvey', 'Henry', 'Isaac', 'Jack', 'Jacob', 'James', 'Jamie', 'Josh', 'Lewis',
      'Luke', 'Max', 'Morgan', 'Oscar', 'Reece',
    ],
    lastNames: [
      'Bellingham', 'Kane', 'Saka', 'Foden', 'Rice', 'Palmer', 'Alexander', 'Stones', 'Pickford', 'Walker',
      'Hayes', 'Brooks', 'Reid', 'Mercer', 'Thorne', 'Blackwell', 'Sterling', 'Gallagher', 'Adams', 'Allen',
      'Armstrong', 'Atkinson', 'Bailey', 'Baker', 'Barker', 'Barnes', 'Bennett', 'Booth', 'Bradley', 'Carter',
      'Chapman', 'Clarke', 'Cooper', 'Dawson', 'Dixon', 'Edwards', 'Ellis', 'Evans', 'Fletcher', 'Foster',
      'Gibson', 'Grant', 'Greenwood', 'Harrison', 'ward',
    ].map((w) => (w === 'ward' ? 'Ward' : w)),
  },
  {
    name: 'Germany',
    code: 'GER',
    confederation: 'Europe',
    domesticLeague: 'GNL',
    colors: { primary: '#F8FAFC', secondary: '#111827' },
    initialPoints: 1805,
    defaultStyle: 'Gegenpress',
    genWeight: 10,
    firstNames: [
      'Jamal', 'Florian', 'Kai', 'Joshua', 'Toni', 'Antonio', 'Ilkay', 'Leon', 'Nico', 'Jonas',
      'Lukas', 'Timo', 'Felix', 'Maximilian', 'Bastian', 'Emil', 'Benedikt', 'Lorenz', 'Alexander', 'Anton',
      'Christoph', 'Daniel', 'David', 'Dominik', 'Erik', 'Fabian', 'Finn', 'Henrik', 'Jakob', 'Jan',
      'Jannis', 'Julian', 'Karl', 'Kevin', 'Kilian', 'Lennart', 'Luca', 'Marcel', 'Marius', 'Moritz',
      'Niklas', 'Noah', 'Pascal', 'Sebastian', 'Tobias',
    ],
    lastNames: [
      'Musiala', 'Wirtz', 'Havertz', 'Kimmich', 'Kroos', 'Rüdiger', 'Gündoğan', 'Goretzka', 'Schlotterbeck', 'Lindemann',
      'Becker', 'Weber', 'Richter', 'Sommer', 'Wagner', 'Werner', 'Brandt', 'Hoffmann', 'Albrecht', 'Bauer',
      'Baumann', 'Berger', 'Böhm', 'Braun', 'Busch', 'Dietrich', 'Engel', 'Fischer', 'Franke', 'Fuchs',
      'Günther', 'Hahn', 'Hartmann', 'Heinrich', 'Herrmann', 'Huber', 'Jäger', 'Kaiser', 'Keller', 'Klein',
      'Koch', 'Köhler', 'Krämer', 'Krause', 'Krüger',
    ],
  },
  {
    name: 'Italy',
    code: 'ITA',
    confederation: 'Europe',
    domesticLeague: 'RPL',
    colors: { primary: '#0066CC', secondary: '#FFFFFF' },
    initialPoints: 1795,
    defaultStyle: 'Catenaccio',
    genWeight: 10,
    firstNames: [
      'Nicolò', 'Federico', 'Alessandro', 'Gianluigi', 'Lorenzo', 'Matteo', 'Marco', 'Riccardo', 'Davide', 'Sandro',
      'Andrea', 'Francesco', 'Giacomo', 'Enzo', 'Filippo', 'Leonardo', 'Stefano', 'Simone', 'Alberto', 'Alessio',
      'Angelo', 'Antonio', 'Christian', 'Claudio', 'Daniele', 'Diego', 'Edoardo', 'Emanuele', 'Fabio', 'Gabriele',
      'Gianluca', 'Giovanni', 'Giulio', 'Luca', 'Manuel', 'Mattia', 'Michele', 'Nicola', 'Paolo', 'Pietro',
      'Roberto', 'Salvatore', 'Samuele', 'Tommaso', 'Vincenzo',
    ],
    lastNames: [
      'Barella', 'Chiesa', 'Bastoni', 'Donnarumma', 'Pellegrini', 'Retegui', 'Verratti', 'Calafiori', 'Frattesi', 'Tonali',
      'Rossi', 'Moretti', 'Marchetti', 'Bianchi', 'Romano', 'Ferraro', 'Di Lorenzo', 'Dimarco', 'Amato', 'Barbieri',
      'Barone', 'Bellini', 'Benedetti', 'Bernardi', 'Bianco', 'Bruno', 'Caputo', 'Caruso', 'Cattaneo', 'Colombo',
      'Conti', 'Coppola', 'Costa', 'D’Angelo', 'De Luca', 'Esposito', 'Fabbri', 'Farina', 'Ferrari', 'Ferretti',
      'Fontana', 'Galli', 'Gatti', 'Giordano', 'Grasso',
    ],
  },
  {
    name: 'Portugal',
    code: 'POR',
    confederation: 'Europe',
    colors: { primary: '#C8102E', secondary: '#006600' },
    initialPoints: 1775,
    defaultStyle: 'Vertical Tiki-Taka',
    genWeight: 5,
    firstNames: [
      'Rafael', 'Bruno', 'Bernardo', 'Rúben', 'Vitinha', 'João', 'Diogo', 'Pedro', 'Gonçalo', 'Nuno',
      'Tiago', 'André', 'Francisco', 'Matheus', 'Miguel', 'Renato', 'Afonso', 'Alexandre', 'António', 'Danilo',
      'David', 'Duarte', 'Eduardo', 'Fábio', 'Filipe', 'Gabriel', 'Guilherme', 'Henrique', 'Hugo', 'Ivo',
      'Jorge', 'Luís', 'Martim', 'Nélson', 'Paulo', 'Ricardo', 'Rodrigo', 'Rui', 'Simão', 'Tomás',
    ],
    lastNames: [
      'Leão', 'Fernandes', 'Silva', 'Dias', 'Félix', 'Cancelo', 'Jota', 'Neto', 'Ramos', 'Mendes',
      'Costa', 'Neves', 'Almeida', 'Carvalho', 'Ferreira', 'Pereira', 'Abreu', 'Alves', 'Antunes', 'Araújo',
      'Azevedo', 'Barbosa', 'Barros', 'Bastos', 'Borges', 'Campos', 'Cardoso', 'Coelho', 'Correia', 'Cunha',
      'Domingues', 'Esteves', 'Figueiredo', 'Fonseca', 'Freitas', 'Gomes', 'Lopes', 'Machado', 'Martins', 'Monteiro',
    ],
  },
  {
    name: 'Netherlands',
    code: 'NED',
    confederation: 'Europe',
    colors: { primary: '#FF6B00', secondary: '#111827' },
    initialPoints: 1765,
    defaultStyle: 'Total Football',
    genWeight: 5,
    firstNames: [
      'Virgil', 'Frenkie', 'Cody', 'Xavi', 'Memphis', 'Tijjani', 'Matthijs', 'Denzel', 'Jeremie', 'Jurriën',
      'Micky', 'Nathan', 'Teun', 'Donyell', 'Bart', 'Quinten', 'Arjen', 'Bram', 'Calvin', 'Daan',
      'Daley', 'Daniël', 'Devyne', 'Floris', 'Gijs', 'Guus', 'Ian', 'Jeroen', 'Joël', 'Joey',
      'Jorrel', 'Justin', 'Kenneth', 'Koen', 'Lars', 'Luuk', 'Maarten', 'Mats', 'Sven', 'Wout',
    ],
    lastNames: [
      'van Dijk', 'de Jong', 'Gakpo', 'Simons', 'Depay', 'Reijnders', 'de Ligt', 'Dumfries', 'Frimpong', 'Timber',
      'van de Ven', 'Aké', 'Jansen', 'Visser', 'Bakker', 'Koster', 'Bos', 'Brouwer', 'de Boer', 'de Groot',
      'de Vries', 'Dekker', 'Dijkstra', 'Geertruida', 'Hato', 'Hendriks', 'Hoekstra', 'Kok', 'Koopmeiners', 'Kramer',
      'Kuiper', 'Maassen', 'Meijer', 'Mulder', 'Peeters', 'Smit', 'van den Berg', 'van der Berg', 'Verhoeven', 'Wieffer',
    ],
  },
  {
    name: 'Belgium',
    code: 'BEL',
    confederation: 'Europe',
    colors: { primary: '#C8102E', secondary: '#FACC15' },
    initialPoints: 1745,
    defaultStyle: 'Possession',
    genWeight: 4,
    firstNames: [
      'Kevin', 'Romelu', 'Jérémy', 'Amadou', 'Youri', 'Leandro', 'Thibaut', 'Loïs', 'Arthur', 'Charles',
      'Wout', 'Timothy', 'Zeno', 'Johan', 'Maxim', 'Dodi', 'Alexis', 'Arne', 'Aster', 'Axel',
      'Benoît', 'Brandon', 'Christian', 'Cyril', 'Dries', 'Eden', 'Hans', 'Jan', 'Jason', 'Koen',
      'Laurent', 'Lucas', 'Matz', 'Michy', 'Nacer', 'Olivier', 'Romeo', 'Sebastiaan', 'Thomas', 'Toby',
    ],
    lastNames: [
      'De Bruyne', 'Lukaku', 'Doku', 'Onana', 'Tielemans', 'Trossard', 'Courtois', 'Openda', 'Theate', 'De Ketelaere',
      'Faes', 'Castagne', 'Debast', 'Bakayoko', 'De Cuyper', 'Vermeeren', 'Alderweireld', 'Batshuayi', 'Bogaerts', 'Carrasco',
      'Casteels', 'Claes', 'De Smet', 'De Winter', 'Dendocker', 'Devos', 'Engels', 'Gillet', 'Goossens', 'Jacobs',
      'Janssens', 'Lambert', 'Lavia', 'Maes', 'Martens', 'Mertens', 'Peeters', 'Saelemaekers', 'Vanaken', 'Witsel',
    ],
  },
  {
    name: 'Croatia',
    code: 'CRO',
    confederation: 'Europe',
    colors: { primary: '#E11D48', secondary: '#FFFFFF' },
    initialPoints: 1715,
    defaultStyle: 'Possession',
    genWeight: 3.5,
    firstNames: [
      'Luka', 'Mateo', 'Joško', 'Marcelo', 'Ivan', 'Andrej', 'Dominik', 'Lovro', 'Mario', 'Martin',
      'Petar', 'Bruno', 'Borna', 'Ante', 'Marko', 'Zlatko', 'Alen', 'Antonio', 'Dario', 'Domagoj',
      'Duje', 'Filip', 'Fran', 'Hrvoje', 'Igor', 'Jakov', 'Josip', 'Karlo', 'Kristijan', 'Marin',
      'Matija', 'Mislav', 'Nikola', 'Roko', 'Šime', 'Stipe', 'Tin', 'Toni', 'Vedran', 'Zvonimir',
    ],
    lastNames: [
      'Modrić', 'Kovačić', 'Gvardiol', 'Brozović', 'Perišić', 'Kramarić', 'Livaković', 'Majer', 'Pašalić', 'Baturina',
      'Sučić', 'Petković', 'Sosa', 'Horvat', 'Kovačević', 'Babić', 'Barišić', 'Blažević', 'Božić', 'Budimir',
      'Ćaleta-Car', 'Erlić', 'Grbić', 'Ivanušec', 'Jakić', 'Juranović', 'Katić', 'Kralj', 'Knežević', 'Kovačić',
      'Livaja', 'Marić', 'Matić', 'Mitrović', 'Oršić', 'Pavlović', 'Perković', 'Šutalo', 'Vlašić', 'Vuković',
    ],
  },
  {
    name: 'Denmark',
    code: 'DEN',
    confederation: 'Europe',
    colors: { primary: '#C8102E', secondary: '#FFFFFF' },
    initialPoints: 1685,
    defaultStyle: 'High Press',
    genWeight: 3,
    firstNames: [
      'Christian', 'Rasmus', 'Pierre-Emile', 'Morten', 'Joachim', 'Andreas', 'Kasper', 'Mikkel', 'Jonas', 'Jesper',
      'Yussuf', 'Victor', 'Patrick', 'Alexander', 'Henrik', 'Soren', 'Anders', 'Anton', 'Asger', 'August',
      'Carl', 'Daniel', 'Elias', 'Emil', 'Filip', 'Frederik', 'Gustav', 'Jacob', 'Jannik', 'Jens',
      'Kristian', 'Lasse', 'Mads', 'Magnus', 'Mathias', 'Nicklas', 'Nikolaj', 'Oliver', 'Oscar', 'Tobias',
    ],
    lastNames: [
      'Eriksen', 'Højlund', 'Højbjerg', 'Hjulmand', 'Andersen', 'Christensen', 'Schmeichel', 'Damsgaard', 'Wind', 'Lindstrøm',
      'Poulsen', 'Kristiansen', 'Dorgu', 'Bah', 'Larsen', 'Lindholm', 'Bak', 'Bech', 'Biereth', 'Bruun',
      'Dolberg', 'Dreyer', 'Frendrup', 'Hansen', 'Hermansen', 'Holm', 'Jensen', 'Jørgensen', 'Kjær', 'Knudsen',
      'Madsen', 'Mæhle', 'Møller', 'Nelsson', 'Nielsen', 'Nørgaard', 'Olsen', 'Pedersen', 'Rasmussen', 'Sørensen',
    ],
  },
  {
    name: 'Switzerland',
    code: 'SUI',
    confederation: 'Europe',
    colors: { primary: '#DC2626', secondary: '#FFFFFF' },
    initialPoints: 1675,
    defaultStyle: 'Balanced',
    genWeight: 3,
    firstNames: [
      'Granit', 'Manuel', 'Yann', 'Breel', 'Dan', 'Denis', 'Remo', 'Fabian', 'Ruben', 'Michel',
      'Zeki', 'Gregor', 'Silvan', 'Nico', 'Noah', 'Ardon', 'Admir', 'Albion', 'Becir', 'Cedric',
      'Christian', 'Dario', 'Djibril', 'Dominik', 'Edimilson', 'Eray', 'Filip', 'Gian', 'Haris', 'Jan',
      'Jonas', 'Jordan', 'Kastriot', 'Kevin', 'Leonidas', 'Loris', 'Luca', 'Matteo', 'Michael', 'Steven',
    ],
    lastNames: [
      'Xhaka', 'Akanji', 'Sommer', 'Embolo', 'Ndoye', 'Zakaria', 'Freuler', 'Schär', 'Vargas', 'Aebischer',
      'Amdouni', 'Kobel', 'Widmer', 'Elvedi', 'Okafor', 'Jashari', 'Ammann', 'Brunner', 'Bürki', 'Cömert',
      'Duah', 'Fassnacht', 'Fernandes', 'Frei', 'Gavranović', 'Itten', 'Keller', 'Lotomba', 'Mbabu', 'Meier',
      'Mvogo', 'Omeragic', 'Rieder', 'Rodríguez', 'Schmid', 'Sierro', 'Steffen', 'Stergiou', 'Zuber', 'Zürcher',
    ],
  },
  {
    name: 'Poland',
    code: 'POL',
    confederation: 'Europe',
    colors: { primary: '#F8FAFC', secondary: '#DC2626' },
    initialPoints: 1630,
    defaultStyle: 'Counter-Attack',
    genWeight: 3,
    firstNames: [
      'Robert', 'Piotr', 'Wojciech', 'Nicola', 'Sebastian', 'Jakub', 'Jan', 'Karol', 'Kacper', 'Przemysław',
      'Paweł', 'Matty', 'Łukasz', 'Bartosz', 'Marek', 'Tomasz', 'Adam', 'Adrian', 'Aleksander', 'Arkadiusz',
      'Bartłomiej', 'Damian', 'Dawid', 'Dominik', 'Filip', 'Grzegorz', 'Kamil', 'Konrad', 'Krzysztof', 'Maciej',
      'Marcin', 'Mateusz', 'Michał', 'Mikołaj', 'Patryk', 'Rafał', 'Szymon', 'Tymoteusz', 'Wiktor', 'Wojtek',
    ],
    lastNames: [
      'Lewandowski', 'Zieliński', 'Szczęsny', 'Zalewski', 'Szymański', 'Kiwior', 'Bednarek', 'Świderski', 'Urbański', 'Frankowski',
      'Dawidowicz', 'Moder', 'Skorupski', 'Bereszyński', 'Nowak', 'Kowalczyk', 'Bielik', 'Buksa', 'Bułka', 'Cash',
      'Drągowski', 'Grosicki', 'Jóźwiak', 'Kamiński', 'Kędziora', 'Kozłowski', 'Krychowiak', 'Linetty', 'Milik', 'Piątek',
      'Piotrowski', 'Puchacz', 'Reca', 'Slisz', 'Szymański', 'Walukiewicz', 'Wiśniewski', 'Wójcik', 'Zieliński', 'Żurkowski',
    ],
  },
  {
    name: 'Serbia',
    code: 'SRB',
    confederation: 'Europe',
    colors: { primary: '#B91C1C', secondary: '#1E3A8A' },
    initialPoints: 1615,
    defaultStyle: 'Direct Football',
    genWeight: 3,
    firstNames: [
      'Dušan', 'Aleksandar', 'Sergej', 'Nikola', 'Strahinja', 'Lazar', 'Predrag', 'Filip', 'Saša', 'Andrija',
      'Nemanja', 'Ivan', 'Miloš', 'Stefan', 'Marko', 'Vuk', 'Aleksa', 'Bogdan', 'Bojan', 'Branko',
      'Darko', 'Dejan', 'Đorđe', 'Dragan', 'Igor', 'Jovan', 'Kosta', 'Luka', 'Matija', 'Milan',
      'Mirko', 'Nenad', 'Ognjen', 'Petar', 'Rade', 'Srđan', 'Uroš', 'Veljko', 'Viktor', 'Vladimir',
    ],
    lastNames: [
      'Vlahović', 'Mitrović', 'Milinković', 'Milenković', 'Pavlović', 'Samardžić', 'Rajković', 'Kostić', 'Lukić', 'Živković',
      'Gudelj', 'Ilić', 'Veljković', 'Petrović', 'Todorović', 'Jović', 'Babić', 'Birmančević', 'Čumić', 'Đuričić',
      'Eraković', 'Gaćinović', 'Grujić', 'Ivanović', 'Janković', 'Jovanović', 'Lazović', 'Maksimović', 'Marinković', 'Mladenović',
      'Nedeljković', 'Nikolić', 'Popović', 'Radonjić', 'Ristić', 'Simić', 'Spajić', 'Stojković', 'Tadić', 'Terzić',
    ],
  },
  {
    name: 'Scotland',
    code: 'SCO',
    confederation: 'Europe',
    colors: { primary: '#00247D', secondary: '#FFFFFF' },
    initialPoints: 1595,
    defaultStyle: 'Wing Play',
    genWeight: 2.8,
    firstNames: [
      'Andrew', 'Scott', 'John', 'Billy', 'Kieran', 'Aaron', 'Ryan', 'Lewis', 'Callum', 'Che',
      'Lyndon', 'Ben', 'Grant', 'Angus', 'Craig', 'Alistair', 'Blair', 'Cameron', 'Connor', 'David',
      'Duncan', 'Euan', 'Finlay', 'Fraser', 'Gavin', 'Graham', 'Greg', 'Hamish', 'Iain', 'Jack',
      'Jamie', 'Kenny', 'Kieran', 'Lawrence', 'Liam', 'Murray', 'Ross', 'Rory', 'Stuart', 'Tommy',
    ],
    lastNames: [
      'Robertson', 'McTominay', 'McGinn', 'Gilmour', 'Tierney', 'Hickey', 'Christie', 'Ferguson', 'McGregor', 'Adams',
      'Dykes', 'Doak', 'Hanley', 'Gunn', 'Hendry', 'MacLeod', 'Armstrong', 'Boyd', 'Brown', 'Burns',
      'Campbell', 'Clark', 'Conway', 'Cooper', 'Davidson', 'Duncan', 'Findlay', 'Fletcher', 'Forrest', 'Fraser',
      'Gordon', 'Hamilton', 'Johnston', 'Kelly', 'McKenna', 'McLean', 'Miller', 'Patterson', 'Porteous', 'Ralston',
    ],
  },

  // ================= SOUTH AMERICA (6) =================
  {
    name: 'Argentina',
    code: 'ARG',
    confederation: 'South America',
    colors: { primary: '#38BDF8', secondary: '#FFFFFF' },
    initialPoints: 1860,
    defaultStyle: 'Vertical Tiki-Taka',
    genWeight: 7.5,
    firstNames: [
      'Julián', 'Lautaro', 'Alexis', 'Enzo', 'Rodrigo', 'Cristian', 'Lisandro', 'Emiliano', 'Nahuel', 'Nicolás',
      'Alejandro', 'Thiago', 'Franco', 'Valentín', 'Santiago', 'Mateo', 'Agustín', 'Ángel', 'Benjamín', 'Bruno',
      'Claudio', 'Damián', 'Diego', 'Eduardo', 'Ezequiel', 'Facundo', 'Federico', 'Germán', 'Giovani', 'Gonzalo',
      'Guido', 'Ignacio', 'Joaquín', 'Juan', 'Leandro', 'Leonardo', 'Lucas', 'Marcos', 'Matías', 'Maximiliano',
      'Paulo', 'Ramiro', 'Tomás',
    ],
    lastNames: [
      'Álvarez', 'Martínez', 'Mac Allister', 'Fernández', 'De Paul', 'Romero', 'Tagliafico', 'Molina', 'González', 'Garnacho',
      'Almada', 'Mastantuono', 'Barco', 'Paz', 'Dybala', 'Lo Celso', 'Acuña', 'Alario', 'Buendía', 'Carboni',
      'Castellanos', 'Correa', 'Di María', 'Domínguez', 'Echeverri', 'Foyth', 'Gómez', 'Medina', 'Montiel', 'Musso',
      'Otamendi', 'Palacios', 'Paredes', 'Pellegrini', 'Pérez', 'Pezzella', 'Rulli', 'Senesi', 'Simeone', 'Soulé',
      'Varela', 'Zeballos', 'Zenón',
    ],
  },
  {
    name: 'Brazil',
    code: 'BRA',
    confederation: 'South America',
    colors: { primary: '#FACC15', secondary: '#15803D' },
    initialPoints: 1830,
    defaultStyle: 'Samba Football',
    genWeight: 8,
    firstNames: [
      'Vinícius', 'Rodrygo', 'Raphinha', 'Bruno', 'Lucas', 'Gabriel', 'Marquinhos', 'Alisson', 'Ederson', 'Endrick',
      'Estêvão', 'Savinho', 'Danilo', 'Éder', 'Matheus', 'João', 'Alexandre', 'André', 'Antony', 'Arthur',
      'Bento', 'Beraldo', 'Bremer', 'Caio', 'Carlos', 'Casemiro', 'Daniel', 'Diego', 'Douglas', 'Eduardo',
      'Felipe', 'Fernando', 'Guilherme', 'Gustavo', 'Henrique', 'Igor', 'Kauã', 'Luiz', 'Murillo', 'Pedro',
      'Rafael', 'Richarlison', 'Rodrigo', 'Thiago', 'Vanderson',
    ],
    lastNames: [
      'Júnior', 'Goes', 'Guimarães', 'Paquetá', 'Magalhães', 'Martinelli', 'Becker', 'Militão', 'Cunha', 'Gomes',
      'Santos', 'Oliveira', 'Silva', 'Costa', 'Barbosa', 'Ribeiro', 'Almeida', 'Alves', 'Araújo', 'Batista',
      'Cardoso', 'Carvalho', 'Castro', 'Correia', 'Dias', 'Duarte', 'Ferreira', 'Fonseca', 'Freitas', 'Henrique',
      'Jesus', 'Lima', 'Lopes', 'Machado', 'Martins', 'Mendes', 'Monteiro', 'Moreira', 'Moura', 'Nunes',
      'Pereira', 'Rocha', 'Rodrigues', 'Sousa', 'Teixeira',
    ],
  },
  {
    name: 'Uruguay',
    code: 'URU',
    confederation: 'South America',
    colors: { primary: '#60A5FA', secondary: '#1E293B' },
    initialPoints: 1755,
    defaultStyle: 'High Press',
    genWeight: 4,
    firstNames: [
      'Federico', 'Darwin', 'Ronald', 'Manuel', 'Rodrigo', 'José', 'Maximiliano', 'Facundo', 'Sergio', 'Nicolás',
      'Mathías', 'Nahitan', 'Giorgian', 'Matías', 'Sebastián', 'Lucas', 'Agustín', 'Brian', 'Bruno', 'Camilo',
      'Cristian', 'Damián', 'Diego', 'Emiliano', 'Fernando', 'Franco', 'Gabriel', 'Guillermo', 'Ignacio', 'Joaquín',
      'Juan', 'Leandro', 'Luciano', 'Luis', 'Martín', 'Mateo', 'Mauro', 'Rafael', 'Santiago', 'Tomás',
    ],
    lastNames: [
      'Valverde', 'Núñez', 'Araújo', 'Ugarte', 'Bentancur', 'Giménez', 'Pellistri', 'Rochet', 'De la Cruz', 'Olivera',
      'Nández', 'De Arrascaeta', 'Viña', 'Cáceres', 'Rodríguez', 'Suárez', 'Álvarez', 'Barrios', 'Bueno', 'Cabrera',
      'Canobbio', 'Coates', 'Fonseca', 'Gómez', 'González', 'Hernández', 'Lemos', 'Marichal', 'Martínez', 'Méndez',
      'Mele', 'Pereyra', 'Piquerez', 'Ramírez', 'Rossi', 'Saracchi', 'Silva', 'Torreira', 'Torres', 'Varela',
    ],
  },
  {
    name: 'Colombia',
    code: 'COL',
    confederation: 'South America',
    colors: { primary: '#FACC15', secondary: '#1D4ED8' },
    initialPoints: 1720,
    defaultStyle: 'Counter-Attack',
    genWeight: 3.5,
    firstNames: [
      'Luis', 'James', 'Jhon', 'Richard', 'Daniel', 'Jefferson', 'Davinson', 'Camilo', 'Yáser', 'Mateus',
      'Rafael', 'Carlos', 'Kevin', 'Santiago', 'Juan', 'Andrés', 'Brayan', 'Cristian', 'Dávinson', 'Deiver',
      'Diego', 'Duván', 'Éder', 'Eduardo', 'Esteban', 'Fabián', 'Felipe', 'Gabriel', 'Gustavo', 'Harold',
      'Jéfferson', 'Johan', 'Jorge', 'José', 'Julián', 'Marino', 'Miguel', 'Nélson', 'Sebastián', 'Yerry',
    ],
    lastNames: [
      'Díaz', 'Rodríguez', 'Durán', 'Ríos', 'Muñoz', 'Lerma', 'Sánchez', 'Vargas', 'Asprilla', 'Arias',
      'Uribe', 'Borré', 'Cuesta', 'Castaño', 'Lucumí', 'Quintero', 'Angulo', 'Barrios', 'Borja', 'Campaz',
      'Carrascal', 'Córdoba', 'Cuadrado', 'Fabra', 'Gómez', 'Hernández', 'Hinestroza', 'Machado', 'Mina', 'Mojica',
      'Montero', 'Morelos', 'Mosquera', 'Muriel', 'Ospina', 'Palacios', 'Portilla', 'Román', 'Sinisterra', 'Zapata',
    ],
  },
  {
    name: 'Ecuador',
    code: 'ECU',
    confederation: 'South America',
    colors: { primary: '#EAB308', secondary: '#1E3A8A' },
    initialPoints: 1640,
    defaultStyle: 'High Press',
    genWeight: 2.5,
    firstNames: [
      'Moisés', 'Piero', 'Pervis', 'Willian', 'Kendry', 'Gonzalo', 'Enner', 'Jeremy', 'Ángelo', 'Félix',
      'Alan', 'Carlos', 'Hernán', 'Kevin', 'Pedro', 'Joao', 'Alexander', 'Allen', 'Anthony', 'Ayrton',
      'Bryan', 'Cristian', 'Diego', 'Édison', 'Jackson', 'Janner', 'Jhegson', 'Joel', 'John', 'Jordy',
      'José', 'Kenny', 'Leonardo', 'Michael', 'Nilson', 'Óscar', 'Patrick', 'Robert', 'Xavier', 'Yaimar',
    ],
    lastNames: [
      'Caicedo', 'Hincapié', 'Estupiñán', 'Pacho', 'Páez', 'Plata', 'Valencia', 'Sarmiento', 'Preciado', 'Torres',
      'Franco', 'Gruezo', 'Galíndez', 'Rodríguez', 'Vite', 'Méndez', 'Angulo', 'Arboleda', 'Arreaga', 'Campana',
      'Cifuentes', 'Corozo', 'Domínguez', 'Estrada', 'Guagua', 'Hurtado', 'Ibarra', 'Medina', 'Mercado', 'Minda',
      'Morán', 'Obando', 'Ordóñez', 'Ortiz', 'Palacios', 'Porozo', 'Quiñónez', 'Ramírez', 'Yeboah', 'Zambrano',
    ],
  },
  {
    name: 'Chile',
    code: 'CHI',
    confederation: 'South America',
    colors: { primary: '#DC2626', secondary: '#1D4ED8' },
    initialPoints: 1580,
    defaultStyle: 'Wing Play',
    genWeight: 2.5,
    firstNames: [
      'Alexis', 'Eduardo', 'Ben', 'Darío', 'Marcelino', 'Erick', 'Paulo', 'Guillermo', 'Gabriel', 'Mauricio',
      'Brayan', 'Rodrigo', 'Vicente', 'Felipe', 'Lucas', 'Diego', 'Alexander', 'Arturo', 'Bastián', 'César',
      'Charles', 'Claudio', 'Cristián', 'Daniel', 'Esteban', 'Eugenio', 'Fabián', 'Francisco', 'Gonzalo', 'Igor',
      'Iván', 'Javier', 'Jean', 'Joaquín', 'Lawrence', 'Matías', 'Maximiliano', 'Nicolás', 'Pablo', 'Tomás',
    ],
    lastNames: [
      'Sánchez', 'Vargas', 'Brereton', 'Osorio', 'Núñez', 'Pulgar', 'Díaz', 'Maripán', 'Suazo', 'Isla',
      'Cortés', 'Echeverría', 'Pizarro', 'Loyola', 'Cepeda', 'Valdés', 'Alarcón', 'Aránguiz', 'Aravena', 'Arias',
      'Assadi', 'Catalán', 'Dávila', 'Fernández', 'Galdames', 'Guerrero', 'Hormazábal', 'Kuscevic', 'Lichnovsky', 'Medel',
      'Mena', 'Montes', 'Mora', 'Palacios', 'Pavez', 'Roco', 'Saldivia', 'Tapia', 'Vidal', 'Vigouroux',
    ],
  },

  // ================= AFRICA (5) =================
  {
    name: 'Morocco',
    code: 'MAR',
    confederation: 'Africa',
    colors: { primary: '#B91C1C', secondary: '#15803D' },
    initialPoints: 1710,
    defaultStyle: 'Counter-Attack',
    genWeight: 3.5,
    firstNames: [
      'Achraf', 'Brahim', 'Youssef', 'Sofyan', 'Noussair', 'Nayef', 'Yassine', 'Azzedine', 'Bilal', 'Eliesse',
      'Amine', 'Soufiane', 'Hakim', 'Ismael', 'Abde', 'Adam', 'Abdelhamid', 'Abderrazak', 'Anass', 'Ayoub',
      'Badr', 'Chadi', 'El Mehdi', 'Hamza', 'Ilias', 'Imran', 'Jawad', 'Karim', 'Mehdi', 'Mohamed',
      'Munir', 'Nabil', 'Oussama', 'Reda', 'Romain', 'Selim', 'Tarik', 'Walid', 'Yahia', 'Zakaria',
    ],
    lastNames: [
      'Hakimi', 'Díaz', 'En-Nesyri', 'Amrabat', 'Mazraoui', 'Aguerd', 'Bounou', 'Ounahi', 'El Khannouss', 'Ben Seghir',
      'Adli', 'Rahimi', 'Ziyech', 'Saibari', 'Ezzalzouli', 'Dari', 'Aboukhlal', 'Akhomach', 'Amallah', 'Attiat-Allah',
      'Aznou', 'Belammari', 'Benoun', 'Boufal', 'Chair', 'Cheddira', 'El Aynaoui', 'El Kaabi', 'El Yamiq', 'Hamdallah',
      'Harit', 'Igamane', 'Louza', 'Maleh', 'Riad', 'Richardson', 'Sabiri', 'Saïss', 'Targhalline', 'Tissoudali',
    ],
  },
  {
    name: 'Senegal',
    code: 'SEN',
    confederation: 'Africa',
    colors: { primary: '#16A34A', secondary: '#FACC15' },
    initialPoints: 1680,
    defaultStyle: 'Direct Football',
    genWeight: 3.2,
    firstNames: [
      'Sadio', 'Nicolas', 'Pape', 'Idrissa', 'Kalidou', 'Édouard', 'Ismaïla', 'Iliman', 'Lamine', 'Habib',
      'Moussa', 'Abdoulaye', 'Pape Matar', 'Cheikhou', 'Boulaye', 'Ibrahima', 'Abdou', 'Alfred', 'Alhassane', 'Amadou',
      'Assane', 'Bouna', 'Cheikh', 'Chérif', 'Dion', 'El Hadji', 'Fodé', 'Formose', 'Gora', 'Ismaël',
      'Krépin', 'Mamadou', 'Mikayil', 'Modou', 'Mory', 'Nampalys', 'Pathé', 'Saliou', 'Seny', 'Youssouf',
    ],
    lastNames: [
      'Mané', 'Jackson', 'Gueye', 'Koulibaly', 'Mendy', 'Sarr', 'Ndiaye', 'Camara', 'Diarra', 'Niakhaté',
      'Seck', 'Diallo', 'Kouyaté', 'Dia', 'Sabaly', 'Mbaye', 'Badji', 'Ballo-Touré', 'Ciss', 'Cissé',
      'Diao', 'Diatta', 'Dieng', 'Diouf', 'Fall', 'Faye', 'Gomis', 'Jakobs', 'Kone', 'Lopy',
      'Mbengue', 'Ndiaye', 'Niang', 'Sané', 'Sima', 'Sow', 'Sylla', 'Thiam', 'Touré', 'Wade',
    ],
  },
  {
    name: 'Nigeria',
    code: 'NGA',
    confederation: 'Africa',
    colors: { primary: '#15803D', secondary: '#FFFFFF' },
    initialPoints: 1645,
    defaultStyle: 'Counter-Attack',
    genWeight: 3.5,
    firstNames: [
      'Victor', 'Ademola', 'Alex', 'Wilfred', 'Calvin', 'Ola', 'Samuel', 'Taiwo', 'Kelechi', 'Frank',
      'Stanley', 'Semi', 'Raphael', 'Chidozie', 'Chukwubuike', 'Tunde', 'Ahmed', 'Akor', 'Alhassan', 'Bright',
      'Bruno', 'Chidera', 'Cyriel', 'Emmanuel', 'Fisayo', 'Francis', 'Gabriel', 'Igoh', 'Isaac', 'Joe',
      'Jordan', 'Kenneth', 'Maduka', 'Moses', 'Nathan', 'Paul', 'Peter', 'Sadiq', 'Terem', 'Umar',
    ],
    lastNames: [
      'Osimhen', 'Lookman', 'Iwobi', 'Ndidi', 'Bassey', 'Aina', 'Chukwueze', 'Awoniyi', 'Iheanacho', 'Onyeka',
      'Nwabali', 'Ajayi', 'Onyedika', 'Okafor', 'Boniface', 'Sanusi', 'Adams', 'Akpoguma', 'Aribo', 'Awaziem',
      'Dele-Bashiru', 'Dennis', 'Dessers', 'Ejuke', 'Ekong', 'Moffi', 'Musa', 'Ndah', 'Ogbene', 'Ogbu',
      'Okoye', 'Omeruo', 'Onuachu', 'Onyemaechi', 'Osayi-Samuel', 'Simon', 'Tella', 'Torunarigha', 'Troost-Ekong', 'Uzoho',
    ],
  },
  {
    name: 'Egypt',
    code: 'EGY',
    confederation: 'Africa',
    colors: { primary: '#DC2626', secondary: '#111827' },
    initialPoints: 1625,
    defaultStyle: 'Counter-Attack',
    genWeight: 3,
    firstNames: [
      'Mohamed', 'Omar', 'Mostafa', 'Trezeguet', 'Emam', 'Marwan', 'Hamdy', 'Ahmed', 'Ramy', 'Ibrahim',
      'Zizo', 'Tarek', 'Hossam', 'Karim', 'Mahmoud', 'Nabil', 'Abdelrahman', 'Akram', 'Ali', 'Amr',
      'Ayman', 'Bilal', 'Essam', 'Hazem', 'Hussein', 'Khaled', 'Mohanad', 'Nasser', 'Osama', 'Ragab',
      'Rami', 'Reda', 'Saad', 'Salah', 'Samy', 'Sherif', 'Taher', 'Wael', 'Yasser', 'Youssef',
    ],
    lastNames: [
      'Salah', 'Marmoush', 'Mohamed', 'Ashour', 'Attia', 'Fathy', 'El Shenawy', 'Rabia', 'Abdelmonem', 'Adel',
      'Hamed', 'Hegazi', 'Sobhi', 'Kouka', 'Elneny', 'Hamdi', 'Abdelhafiz', 'Abdelmageed', 'Afsha', 'Alaa',
      'El Shahat', 'El Solia', 'Faisal', 'Fathi', 'Fotouh', 'Gabr', 'Gamal', 'Hassan', 'Kamal', 'Lasheen',
      'Mansi', 'Metwally', 'Morsi', 'Nassar', 'Refaat', 'Samir', 'Shobeir', 'Tawfik', 'Warda', 'Zaki',
    ],
  },
  {
    name: 'Ivory Coast',
    code: 'CIV',
    confederation: 'Africa',
    colors: { primary: '#EA580C', secondary: '#16A34A' },
    initialPoints: 1620,
    defaultStyle: 'Wing Play',
    genWeight: 3,
    firstNames: [
      'Franck', 'Sébastien', 'Amad', 'Simon', 'Evan', 'Odilon', 'Seko', 'Nicolas', 'Oumar', 'Wilfried',
      'Jean', 'Karim', 'Yahia', 'Ibrahim', 'Guéla', 'Evann', 'Abakar', 'Amadou', 'Bazoumana', 'Bénie',
      'Christian', 'Christopher', 'Clément', 'Emmanuel', 'Éric', 'Ghislain', 'Hamed', 'Ismaël', 'Jean-Philippe', 'Jérémie',
      'Kader', 'Lazare', 'Mahmoud', 'Max', 'Mohamed', 'Nemanja', 'Serge', 'Sinaly', 'Willy', 'Yannick',
    ],
    lastNames: [
      'Kessié', 'Haller', 'Diallo', 'Adingra', 'Ndicka', 'Kossounou', 'Fofana', 'Pépé', 'Diakité', 'Singo',
      'Seri', 'Konaté', 'Sangaré', 'Doué', 'Guessand', 'Agbadou', 'Amani', 'Aurier', 'Bailly', 'Bamba',
      'Boga', 'Boly', 'Cornet', 'Coulibaly', 'Dendoncker', 'Diomandé', 'Gradel', 'Keïta', 'Kouamé', 'Krasso',
      'Operi', 'Ouattara', 'Touré', 'Traorè', 'Traoré', 'Yao', 'Zaha', 'Zogbo', 'Kouassi', 'Gbamin',
    ],
  },

  // ================= ASIA (4) =================
  {
    name: 'Japan',
    code: 'JPN',
    confederation: 'Asia',
    colors: { primary: '#1D4ED8', secondary: '#FFFFFF' },
    initialPoints: 1690,
    defaultStyle: 'High Press',
    genWeight: 3.5,
    firstNames: [
      'Takefusa', 'Kaoru', 'Wataru', 'Takehiro', 'Ko', 'Ao', 'Hidemasa', 'Ayase', 'Ritsu', 'Takumi',
      'Daizen', 'Kyogo', 'Zion', 'Yukinari', 'Keito', 'Kenji', 'Atsuki', 'Daichi', 'Daiya', 'Gaku',
      'Haruto', 'Hayao', 'Hiroki', 'Joel', 'Junya', 'Kaishu', 'Keisuke', 'Koki', 'Kota', 'Kuryu',
      'Mao', 'Maya', 'Reo', 'Riku', 'Ryoya', 'Seiya', 'Shogo', 'Takuma', 'Tsuyoshi', 'Yuto',
    ],
    lastNames: [
      'Kubo', 'Mitoma', 'Endo', 'Tomiyasu', 'Itakura', 'Tanaka', 'Morita', 'Ueda', 'Doan', 'Minamino',
      'Maeda', 'Furuhashi', 'Suzuki', 'Sugawara', 'Nakamura', 'Watanabe', 'Asano', 'Fujita', 'Hashioka', 'Hatate',
      'Hosoya', 'Ito', 'Kamada', 'Kawabe', 'Koga', 'Machida', 'Matsuki', 'Morishita', 'Nagatomo', 'Ogawa',
      'Ohashi', 'Osako', 'Sano', 'Sekine', 'Soma', 'Takai', 'Taniguchi', 'Yamamoto', 'Yoshida', 'Sakai',
    ],
  },
  {
    name: 'South Korea',
    code: 'KOR',
    confederation: 'Asia',
    colors: { primary: '#E11D48', secondary: '#1E293B' },
    initialPoints: 1650,
    defaultStyle: 'Counter-Attack',
    genWeight: 3,
    firstNames: [
      'Heung-min', 'Kang-in', 'Min-jae', 'Hwang', 'Jae-sung', 'In-beom', 'Young-woo', 'Hyun-woo', 'Hee-chan', 'Gue-sung',
      'Seung-ho', 'Jun-ho', 'Ji-sung', 'Seo-jun', 'Min-jun', 'Hyun-seok', 'Beom-keun', 'Bo-kyung', 'Byung-kwan', 'Chang-hoon',
      'Dong-gyeong', 'Dong-jun', 'Eom', 'Han-beom', 'Hyun-gyu', 'Jae-ik', 'Ji-soo', 'Jin-gyu', 'Jin-seob', 'Joo-ho',
      'Min-kyu', 'Moon-hwan', 'Myung-jae', 'Se-hun', 'Seung-gyu', 'Tae-hwan', 'Ui-jo', 'Woo-yeong', 'Yong-woo', 'Yu-min',
    ],
    lastNames: [
      'Son', 'Lee', 'Kim', 'Hwang', 'Park', 'Cho', 'Seol', 'Jung', 'Paik', 'Bae',
      'Hong', 'Kang', 'Choi', 'Yoon', 'Jang', 'Lim', 'Ahn', 'Baek', 'Cha', 'Chung',
      'Eom', 'Go', 'Han', 'Jeon', 'Jeong', 'Jin', 'Joo', 'Ko', 'Koo', 'Kwon',
      'Moon', 'Na', 'Nam', 'Noh', 'Oh', 'Ryu', 'Seo', 'Shin', 'Song', 'Yang',
    ],
  },
  {
    name: 'Australia',
    code: 'AUS',
    confederation: 'Asia',
    colors: { primary: '#FACC15', secondary: '#15803D' },
    initialPoints: 1585,
    defaultStyle: 'Long Ball',
    genWeight: 2.5,
    firstNames: [
      'Mathew', 'Harry', 'Jackson', 'Aziz', 'Craig', 'Aiden', 'Keanu', 'Jordan', 'Riley', 'Mitchell',
      'Nestory', 'Cameron', 'Connor', 'Kye', 'Nathaniel', 'Martin', 'Adam', 'Alexander', 'Apostolos', 'Bailey',
      'Brandon', 'Callan', 'Callum', 'Daniel', 'Dean', 'Fran', 'Garang', 'Gethin', 'Harrison', 'Hayden',
      'Jamie', 'Jason', 'Joe', 'Joshua', 'Lewis', 'Marco', 'Massimo', 'Milos', 'Mohamed', 'Sam',
    ],
    lastNames: [
      'Ryan', 'Souttar', 'Irvine', 'Behich', 'Goodwin', 'O’Neill', 'Baccus', 'Bos', 'McGree', 'Duke',
      'Irankunda', 'Burgess', 'Metcalfe', 'Rowles', 'Atkinson', 'Boyle', 'Arzani', 'Borrello', 'Circati', 'Cummings',
      'Degenek', 'Devlin', 'Elder', 'Forrest', 'Gauci', 'Geria', 'Giannou', 'Hrustic', 'Izzo', 'Jones',
      'Karačić', 'Kuol', 'Leckie', 'Luongo', 'Maclaren', 'Miller', 'Mooy', 'Nisbet', 'Stensness', 'Taggart',
    ],
  },
  {
    name: 'Saudi Arabia',
    code: 'KSA',
    confederation: 'Asia',
    domesticLeague: 'EFL',
    colors: { primary: '#15803D', secondary: '#FFFFFF' },
    initialPoints: 1560,
    defaultStyle: 'Possession',
    genWeight: 6,
    firstNames: [
      'Salem', 'Firas', 'Saud', 'Hassan', 'Mohamed', 'Ali', 'Nasser', 'Saleh', 'Abdulelah', 'Yasir',
      'Sultan', 'Faisal', 'Nawaf', 'Musab', 'Abdullah', 'Ayman', 'Abdulaziz', 'Abdulrahman', 'Ahmed', 'Ammar',
      'Awn', 'Fahad', 'Faris', 'Hamed', 'Haroune', 'Hussain', 'Ibrahim', 'Khalid', 'Majed', 'Marwan',
      'Meshal', 'Moteb', 'Muhannad', 'Mukhtar', 'Raghid', 'Rayan', 'Saad', 'Sami', 'Tariq', 'Turki',
      'Ziyad', 'Yasser',
    ],
    lastNames: [
      'Al-Dawsari', 'Al-Buraikan', 'Abdulhamid', 'Tambakti', 'Kanno', 'Al-Bulayhi', 'Al-Shahrani', 'Al-Shehri', 'Al-Malki', 'Al-Ghannam',
      'Al-Ghamdi', 'Al-Aqidi', 'Al-Juwayr', 'Al-Khaibari', 'Yahya', 'Radif', 'Al-Amri', 'Al-Awdah', 'Al-Bishi', 'Al-Faraj',
      'Al-Harbi', 'Al-Hassan', 'Al-Johani', 'Al-Kassar', 'Al-Muwallad', 'Al-Najei', 'Al-Nassar', 'Al-Otaibi', 'Al-Qahtani', 'Al-Qarni',
      'Al-Rubaie', 'Al-Sahafi', 'Al-Saluli', 'Al-Shanqeeti', 'Al-Suqoor', 'Al-Thani', 'Asiri', 'Fallatah', 'Hawsawi', 'Madou',
      'Maran', 'Sharahili',
    ],
  },

  // ================= NORTH/CENTRAL AMERICA (3) =================
  {
    name: 'USA',
    code: 'USA',
    confederation: 'North/Central America',
    colors: { primary: '#1E3A8A', secondary: '#DC2626' },
    initialPoints: 1670,
    defaultStyle: 'High Press',
    genWeight: 3.5,
    firstNames: [
      'Christian', 'Weston', 'Tyler', 'Giovanni', 'Antonee', 'Folarin', 'Timothy', 'Yunus', 'Chris', 'Sergiño',
      'Matt', 'Ricardo', 'Josh', 'Johnny', 'Brenden', 'Tanner', 'Aidan', 'Auston', 'Benjamin', 'Brandon',
      'Cade', 'Cameron', 'Cole', 'Diego', 'Ethan', 'Gianluca', 'Griffin', 'Haji', 'Jack', 'Joe',
      'John', 'Jordan', 'Kellyn', 'Luca', 'Malik', 'Mark', 'Miles', 'Patrick', 'Paxten', 'Walker',
    ],
    lastNames: [
      'Pulisic', 'McKennie', 'Adams', 'Reyna', 'Robinson', 'Balogun', 'Weah', 'Musah', 'Richards', 'Dest',
      'Turner', 'Pepi', 'Sargent', 'Cardoso', 'Aaronson', 'Tessmann', 'Acosta', 'Busio', 'Carter-Vickers', 'Cowell',
      'Cremaschi', 'de la Torre', 'Fossey', 'Freese', 'Horvath', 'Luna', 'McGlynn', 'McKenzie', 'Morris', 'Paredes',
      'Ream', 'Reynolds', 'Scally', 'Schulte', 'Steffen', 'Tillman', 'Tolkin', 'Trusty', 'Vazquez', 'Wright',
    ],
  },
  {
    name: 'Mexico',
    code: 'MEX',
    confederation: 'North/Central America',
    colors: { primary: '#15803D', secondary: '#DC2626' },
    initialPoints: 1655,
    defaultStyle: 'Wing Play',
    genWeight: 3.5,
    firstNames: [
      'Edson', 'Santiago', 'Hirving', 'Raúl', 'Johan', 'César', 'Luis', 'Orbelín', 'Julián', 'Guillermo',
      'Alexis', 'Roberto', 'Erick', 'Jesús', 'Carlos', 'Diego', 'Alan', 'Ángel', 'Brian', 'César',
      'Érick', 'Fernando', 'Fidel', 'Gerardo', 'Henry', 'Israel', 'Jorge', 'José', 'Kevin', 'Marcel',
      'Mateo', 'Obed', 'Omar', 'Ozziel', 'Rodrigo', 'Rogelio', 'Sebastián', 'Uriel', 'Víctor', 'Yael',
    ],
    lastNames: [
      'Álvarez', 'Giménez', 'Lozano', 'Jiménez', 'Vásquez', 'Montes', 'Chávez', 'Pineda', 'Quiñones', 'Ochoa',
      'Vega', 'Alvarado', 'Sánchez', 'Gallardo', 'Romo', 'Lainez', 'Acevedo', 'Aguirre', 'Angulo', 'Antuna',
      'Araujo', 'Arteaga', 'Beltrán', 'Campos', 'Córdova', 'Cortizo', 'Funes Mori', 'García', 'Gómez', 'Gutiérrez',
      'Guzmán', 'Huerta', 'Lara', 'Malagón', 'Martín', 'Mozo', 'Orozco', 'Reyes', 'Ruiz', 'Sepúlveda',
    ],
  },
  {
    name: 'Canada',
    code: 'CAN',
    confederation: 'North/Central America',
    colors: { primary: '#DC2626', secondary: '#FFFFFF' },
    initialPoints: 1590,
    defaultStyle: 'Counter-Attack',
    genWeight: 2.5,
    firstNames: [
      'Alphonso', 'Jonathan', 'Stephen', 'Cyle', 'Tajon', 'Alistair', 'Moïse', 'Derek', 'Ismaël', 'Jacob',
      'Maxime', 'Liam', 'Richie', 'Kamal', 'Mathieu', 'Theo', 'Ali', 'Atiba', 'Charles', 'Daniel',
      'Dayne', 'Deandre', 'Domenico', 'Iké', 'Jacen', 'Joel', 'Junior', 'Kobe', 'Kyle', 'Lucas',
      'Luc', 'Mark-Anthony', 'Milan', 'Niko', 'Oluwaseyi', 'Promise', 'Sam', 'Samuel', 'Scott', 'Zorhan',
    ],
    lastNames: [
      'Davies', 'David', 'Eustáquio', 'Larin', 'Buchanan', 'Johnston', 'Bombito', 'Cornelius', 'Koné', 'Shaffelburg',
      'Crépeau', 'Millar', 'Laryea', 'Miller', 'Choinière', 'Bair', 'Adekugbe', 'Ahmed', 'Bassong', 'Borjan',
      'Brym', 'Cavallini', 'de Fougerolles', 'Farsi', 'Fraser', 'Hoilett', 'Hutchinson', 'Jebbison', 'Kaye', 'Kennedy',
      'Knight-Lebel', 'Marshall-Rutty', 'Nelson', 'Oluwaseyi', 'Osorio', 'Pantemis', 'Piette', 'Sigur', 'St. Clair', 'Waterman',
    ],
  },
];

export const NATIONAL_TEAM_BY_NAME: Record<string, NationSpec> = Object.fromEntries(
  NATIONAL_TEAMS_32.map((n) => [n.name, n])
);

export const NATIONAL_TEAM_BY_CODE: Record<string, NationSpec> = Object.fromEntries(
  NATIONAL_TEAMS_32.map((n) => [n.code, n])
);

export const ALL_32_NATION_NAMES: string[] = NATIONAL_TEAMS_32.map((n) => n.name);

export const NATION_NAME_POOLS: Record<string, { first: string[]; last: string[] }> = Object.fromEntries(
  NATIONAL_TEAMS_32.map((n) => [n.name, { first: n.firstNames, last: n.lastNames }])
);

export const LEGACY_NAT_CODE_MAP: Record<string, string> = {
  ENG: 'England',
  ITA: 'Italy',
  GER: 'Germany',
  FRA: 'France',
  ESP: 'Spain',
  KSA: 'Saudi Arabia',
  SAU: 'Saudi Arabia',
  POR: 'Portugal',
  NED: 'Netherlands',
  BEL: 'Belgium',
  CRO: 'Croatia',
  DEN: 'Denmark',
  SUI: 'Switzerland',
  POL: 'Poland',
  SRB: 'Serbia',
  SCO: 'Scotland',
  BRA: 'Brazil',
  ARG: 'Argentina',
  URU: 'Uruguay',
  COL: 'Colombia',
  CHI: 'Chile',
  ECU: 'Ecuador',
  MAR: 'Morocco',
  SEN: 'Senegal',
  NGA: 'Nigeria',
  EGY: 'Egypt',
  CIV: 'Ivory Coast',
  JPN: 'Japan',
  KOR: 'South Korea',
  AUS: 'Australia',
  USA: 'USA',
  MEX: 'Mexico',
  CAN: 'Canada',
};

const LEGACY_REGION_MAP: Record<string, string[]> = {
  AFR: ['Morocco', 'Senegal', 'Nigeria', 'Egypt', 'Ivory Coast'],
  ASI: ['Japan', 'South Korea', 'Saudi Arabia', 'Australia'],
  EAS: ['Croatia', 'Serbia', 'Poland', 'Denmark'],
};

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function normalizeNationality(
  rawNat?: string | null,
  leagueCodeHint?: string | null,
  playerSeedHint?: string
): string {
  const trimmed = (rawNat || '').trim();
  if (trimmed && NATIONAL_TEAM_BY_NAME[trimmed]) return trimmed;
  const upper = trimmed.toUpperCase();
  if (upper && LEGACY_NAT_CODE_MAP[upper]) return LEGACY_NAT_CODE_MAP[upper];
  if (upper && LEGACY_REGION_MAP[upper]) {
    const options = LEGACY_REGION_MAP[upper];
    const idx = deterministicHash(playerSeedHint || trimmed) % options.length;
    return options[idx];
  }
  if (leagueCodeHint && LEAGUE_NATION_MAP[leagueCodeHint]) {
    return LEAGUE_NATION_MAP[leagueCodeHint];
  }
  if (playerSeedHint) {
    return NATIONAL_TEAMS_32[deterministicHash(playerSeedHint) % NATIONAL_TEAMS_32.length].name;
  }
  return 'England';
}

export const BALLON_DOR_MULTIPLIERS = {
  WORLD_CUP_WINNER: 1.32,
  WORLD_CUP_FINALIST: 1.18,
  CWC_WINNER: 1.26,
  REGIONAL_LEAGUE_WINNER: 1.10,
} as const;

export const STARTER_NEED: Record<string, number> = {
  GK: 1,
  CB: 2,
  LB: 1,
  RB: 1,
  CDM: 1,
  CM: 2,
  CAM: 1,
  LW: 1,
  RW: 1,
  ST: 1,
};

export const MIN_DEPTH: Record<string, number> = {
  GK: 2,
  CB: 3,
  LB: 1,
  RB: 1,
  CDM: 1,
  CM: 2,
  CAM: 1,
  LW: 1,
  RW: 1,
  ST: 1,
};

export const MAX_SQUAD_BUY = 28;

export const LEAGUES_CLUBS: Record<
  string,
  { name: string; clubs: Array<[string, number]> }
> = {
  RPL: {
    name: 'Heritage Premier League',
    clubs: [
      ['Clarence House', 5.0],
      ['Highgrove Park', 5.0],
      ['Glamis Castle', 4.5],
      ['Alnwick Castle', 4.5],
      ['Warwick Castle', 4.5],
      ['Dover Castle', 4.0],
      ['Conwy Castle', 4.0],
      ['Harlech Castle', 4.0],
      ['Stirling Castle', 4.0],
      ['Bamburgh United', 3.5],
      ['Tintagel Rovers', 3.5],
      ['Lindisfarne FC', 3.5],
      ['Caernarfon Borough', 3.5],
      ['Scone Palace', 3.0],
      ['Barnard Castle', 3.0],
      ['Bodiam United', 3.0],
    ],
  },
  EPL: {
    name: 'English Premier League',
    clubs: [
      ['Yorkshire Dales', 5.0],
      ['Lancashire Mills', 5.0],
      ['Durham Colliery', 4.5],
      ['Cornwall Clayworks', 4.5],
      ['Kent Hopfields', 4.5],
      ['Norfolk Broads', 4.0],
      ['Suffolk Wool', 4.0],
      ['Sussex Downs', 4.0],
      ['Surrey Heaths', 4.0],
      ['Dorset Jurassic', 3.5],
      ['Devon Moors', 3.5],
      ['Somerset Levels', 3.5],
      ['Wiltshire Downs', 3.5],
      ['Hampshire Forest', 3.0],
      ['Berkshire Thames', 3.0],
      ['Hertfordshire Chiltern', 3.0],
    ],
  },
  EFL: {
    name: 'Expensive Football League',
    clubs: [
      ['Monaco Royale', 5.0],
      ['Dubai Marina', 5.0],
      ['Singapore Bay', 4.5],
      ['Macau Palace', 4.5],
      ['Abu Dhabi Palace', 4.5],
      ['Doha Corniche', 4.0],
      ['Riyadh Kingdom', 4.0],
      ['Geneva Trust', 4.0],
      ['Zurich Private', 4.0],
      ['Vienna Opera', 3.5],
      ['Prague Clocktower', 3.5],
      ['Budapest Baths', 3.5],
      ['Warsaw Phoenix', 3.5],
      ['Athens Acropolis', 3.0],
      ['Istanbul Bosphorus', 3.0],
      ['Milan Navigli', 3.0],
    ],
  },
  GNL: {
    name: 'German National League',
    clubs: [
      ['Berlin Brandenburg', 5.0],
      ['Munich Hofbräu', 5.0],
      ['Hamburg Speicherstadt', 4.5],
      ['Frankfurt Skyline', 4.5],
      ['Cologne Dom', 4.5],
      ['Stuttgart Motorwerk', 4.0],
      ['Düsseldorf Altstadt', 4.0],
      ['Dresden Elbe', 4.0],
      ['Leipzig Gewandhaus', 4.0],
      ['Nuremberg Christkindl', 3.5],
      ['Heidelberg Schloss', 3.5],
      ['Freiburg Schwarzwald', 3.5],
      ['Hannover Messe', 3.5],
      ['Bremen Schnoor', 3.0],
      ['Augsburg Fugger', 3.0],
      ['Trier Porta Nigra', 3.0],
    ],
  },
  FNL: {
    name: 'French National League',
    clubs: [
      ['Paris Louvre', 5.0],
      ['Marseille Vieux Port', 5.0],
      ['Lyon Fourvière', 4.5],
      ['Bordeaux Chartrons', 4.5],
      ['Lille Vieux Lille', 4.5],
      ['Nice Promenade', 4.0],
      ['Nantes Estuaire', 4.0],
      ['Strasbourg Petite France', 4.0],
      ['Rennes Thabor', 4.0],
      ['Montpellier Comédie', 3.5],
      ['Toulouse Capitole', 3.5],
      ['Cannes Croisette', 3.5],
      ['Avignon Palais', 3.5],
      ['Biarritz Basque', 3.0],
      ['Annecy Lac', 3.0],
      ['Aix Mirabeau', 3.0],
    ],
  },
  SFD: {
    name: 'Spanish First Division',
    clubs: [
      ['Madrid Sol', 5.0],
      ['Barcelona Gràcia', 5.0],
      ['Sevilla Triana', 4.5],
      ['Valencia Fallas', 4.5],
      ['Bilbao Casco', 4.5],
      ['San Sebastián Parte Vieja', 4.0],
      ['Zaragoza Pilar', 4.0],
      ['Málaga Costa', 4.0],
      ['Murcia Huerta', 4.0],
      ['Valladolid Pisuerga', 3.5],
      ['Oviedo Fontán', 3.5],
      ['Santander Sardinero', 3.5],
      ['Alicante Explanada', 3.5],
      ['Córdoba Patios', 3.0],
      ['Granada Albaicín', 3.0],
      ['Toledo Judería', 3.0],
    ],
  },
};

export const TIER2_LEAGUES_CLUBS: Record<
  string,
  { name: string; clubs: Array<[string, number]> }
> = {
  RPL2: {
    name: 'Heritage Division 2',
    clubs: [
      ['Windsor Mews', 2.8],
      ['Balmoral Lodge', 2.8],
      ['Hampton Court', 2.6],
      ['Kensington Gate', 2.6],
      ['Chatsworth Hall', 2.5],
      ['Blenheim Manor', 2.4],
      ['Leeds Abbey', 2.4],
      ['Dunfermline Abbey', 2.3],
      ['Culzean Bay', 2.3],
      ['Tantallon Cliffs', 2.2],
      ['Kenilworth Priory', 2.1],
      ['Corfe Ridge', 2.1],
      ['Raglan Keep', 2.0],
      ['Carisbrooke Hill', 1.9],
      ['Pevensey Marsh', 1.9],
      ['Rochester Bridge', 1.8],
    ],
  },
  EPL2: {
    name: 'English Division 2',
    clubs: [
      ['Cambridgeshire Fens', 2.9],
      ['Lincolnshire Wolds', 2.8],
      ['Cumbria Lakes', 2.7],
      ['Northumberland Coast', 2.6],
      ['Cheshire Plains', 2.6],
      ['Shropshire Hills', 2.5],
      ['Staffordshire Potteries', 2.4],
      ['Worcestershire Malvern', 2.4],
      ['Gloucestershire Cotswolds', 2.3],
      ['Oxfordshire Vale', 2.2],
      ['Buckinghamshire Beech', 2.2],
      ['Essex Estuaries', 2.1],
      ['Bedfordshire Greensand', 2.0],
      ['Rutland Water', 2.0],
      ['Herefordshire Marches', 1.9],
      ['Derbyshire Peak', 1.9],
    ],
  },
  EFL2: {
    name: 'Expensive Division 2',
    clubs: [
      ['Jeddah Red Sea', 2.9],
      ['Kuwait Towers', 2.8],
      ['Manama Pearl', 2.7],
      ['Muscat Cove', 2.6],
      ['Luxembourg Kirchberg', 2.6],
      ['Monaco Fontvieille', 2.5],
      ['Oslo Fjord', 2.4],
      ['Stockholm Archipelago', 2.4],
      ['Copenhagen Nyhavn', 2.3],
      ['Helsinki Harbour', 2.2],
      ['Dublin Docklands', 2.2],
      ['Lisbon Belém', 2.1],
      ['Madrid Salamanca', 2.0],
      ['Brussels Louise', 2.0],
      ['Amsterdam Canal', 1.9],
      ['Antwerp Diamond', 1.8],
    ],
  },
  GNL2: {
    name: 'German Division 2',
    clubs: [
      ['Dortmund Westfalen', 2.9],
      ['Duisburg Hafen', 2.8],
      ['Essen Zollverein', 2.7],
      ['Bochum Ruhr', 2.6],
      ['Kiel Förde', 2.6],
      ['Lübeck Holstentor', 2.5],
      ['Rostock Warnemünde', 2.4],
      ['Karlsruhe Fächer', 2.4],
      ['Mainz Gutenberg', 2.3],
      ['Mannheim Quadrat', 2.2],
      ['Würzburg Residenz', 2.2],
      ['Regensburg Steinerne', 2.1],
      ['Ulm Münster', 2.0],
      ['Aachen Kaiserdom', 2.0],
      ['Potsdam Sanssouci', 1.9],
      ['Erfurt Krämerbrücke', 1.8],
    ],
  },
  FNL2: {
    name: 'French Division 2',
    clubs: [
      ['Saint-Étienne Verts', 2.8],
      ['Lens Bollaert', 2.8],
      ['Lorient Morbihan', 2.6],
      ['Reims Champagne', 2.6],
      ['Metz Moselle', 2.5],
      ['Nancy Stanislas', 2.4],
      ['Caen Guillaume', 2.4],
      ['Le Havre Seine', 2.3],
      ['Auxerre Yonne', 2.3],
      ['Sochaux Doubs', 2.2],
      ['Grenoble Isère', 2.1],
      ['Dijon Ducs', 2.1],
      ['Clermont Auvergne', 2.0],
      ['Amiens Somme', 1.9],
      ['Pau Pyrénées', 1.9],
      ['Ajaccio Corse', 1.8],
    ],
  },
  SFD2: {
    name: 'Spanish Division 2',
    clubs: [
      ['Cádiz Caleta', 2.8],
      ['Gijón Molinón', 2.8],
      ['A Coruña Torre', 2.7],
      ['Vigo Ría', 2.6],
      ['Palma Catedral', 2.6],
      ['Pamplona Navarrería', 2.5],
      ['Tenerife Teide', 2.4],
      ['Las Palmas Canteras', 2.4],
      ['Elche Palmeral', 2.3],
      ['Almería Alcazaba', 2.2],
      ['Huelva Odiel', 2.2],
      ['Burgos Cid', 2.1],
      ['Salamanca Plaza', 2.0],
      ['Girona Onyar', 2.0],
      ['Tarragona Anfiteatro', 1.9],
      ['Albacete Navaja', 1.8],
    ],
  },
};

export const ALL_LEAGUES_CLUBS: Record<
  string,
  { name: string; tier: 1 | 2; pairedLeague?: string; clubs: Array<[string, number]> }
> = {
  ...Object.fromEntries(
    Object.entries(LEAGUES_CLUBS).map(([lg, info]) => [
      lg,
      { ...info, tier: 1 as const, pairedLeague: TIER1_TO_TIER2_MAP[lg] },
    ])
  ),
  ...Object.fromEntries(
    Object.entries(TIER2_LEAGUES_CLUBS).map(([lg, info]) => [
      lg,
      { ...info, tier: 2 as const, pairedLeague: TIER2_TO_TIER1_MAP[lg] },
    ])
  ),
};

export const FORMATIONS: Record<string, string[]> = {
  '4-3-3': ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'CM', 'CM', 'LW', 'ST', 'RW'],
  '4-2-3-1': ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CDM', 'CAM', 'LW', 'RW', 'ST'],
  '4-4-2': ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'RM', 'ST', 'ST'],
  '3-4-3': ['GK', 'CB', 'CB', 'CB', 'LM', 'CM', 'CM', 'RM', 'LW', 'ST', 'RW'],
  '5-3-2': ['GK', 'LB', 'CB', 'CB', 'CB', 'RB', 'CM', 'CM', 'CAM', 'ST', 'ST'],
  '5-4-1': ['GK', 'LB', 'CB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'RM', 'ST'],
  '4-5-1': ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'CAM', 'RM', 'ST'],
  '4-1-2-3': ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CM', 'CM', 'LW', 'ST', 'RW'],
  '4-2-1-3': ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CDM', 'CAM', 'LW', 'ST', 'RW'],
  '4-4-1-1': ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'RM', 'CAM', 'ST'],
  '4-2-2-2': ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CDM', 'CAM', 'CAM', 'ST', 'ST'],
  '4-1-4-1': ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'LM', 'CM', 'CM', 'RM', 'ST'],
  '4-2-4': ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'CM', 'LW', 'ST', 'ST', 'RW'],
  '3-5-2': ['GK', 'CB', 'CB', 'CB', 'LM', 'CDM', 'CM', 'CM', 'RM', 'ST', 'ST'],
  '5-2-3': ['GK', 'LB', 'CB', 'CB', 'CB', 'RB', 'CM', 'CM', 'LW', 'ST', 'RW'],
  '4-4-2 Diamond': ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CM', 'CM', 'CAM', 'ST', 'ST'],
  '4-1-3-2': ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'LM', 'CM', 'RM', 'ST', 'ST'],
  '5-2-2-1': ['GK', 'LB', 'CB', 'CB', 'CB', 'RB', 'CM', 'CM', 'CAM', 'CAM', 'ST'],
  '4-3-2-1': ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'CM', 'CM', 'CAM', 'CAM', 'ST'],
  '3-4-1-2': ['GK', 'CB', 'CB', 'CB', 'LM', 'CM', 'CM', 'RM', 'CAM', 'ST', 'ST'],
};

export const TEN_MAN_FORMATIONS: Record<string, string[]> = {
  '4-4-1': ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'RM', 'ST'],
  '4-3-2': ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'CM', 'CM', 'ST', 'ST'],
  '4-2-3': ['GK', 'LB', 'CB', 'CB', 'RB', 'CDM', 'CM', 'LW', 'ST', 'RW'],
  '5-3-1': ['GK', 'LB', 'CB', 'CB', 'CB', 'RB', 'CM', 'CM', 'CM', 'ST'],
  '5-2-2': ['GK', 'LB', 'CB', 'CB', 'CB', 'RB', 'CM', 'CM', 'ST', 'ST'],
  '3-4-2': ['GK', 'CB', 'CB', 'CB', 'LM', 'CM', 'CM', 'RM', 'ST', 'ST'],
};

export function resolveFormationSlots(formation: string): string[] {
  return FORMATIONS[formation] || TEN_MAN_FORMATIONS[formation] || FORMATIONS['4-3-3'];
}

export const NATURAL_WING_PAIR: Record<string, string> = {
  LW: 'LM',
  LM: 'LW',
  RW: 'RM',
  RM: 'RW',
};

/**
 * Wide midfielders (LM/RM) and wingers (LW/RW) share the same natural flank
 * role across formations (e.g. 4-4-2 lower wingers vs 4-3-3 high wingers).
 */
export function isNaturalWingEquivalent(
  pos: string | null | undefined,
  slot: string | null | undefined
): boolean {
  if (!pos || !slot) return false;
  return pos === slot || NATURAL_WING_PAIR[pos] === slot;
}

export const ADJACENT_ROLE_MAP: Record<string, string[]> = {
  CAM: ['CM'],
  CM: ['CAM', 'CDM'],
  CDM: ['CM'],
  LB: ['LM'],
  LM: ['LB'],
  RB: ['RM'],
  RM: ['RB'],
};

/**
 * Natural adjacent tactical roles across formation shapes
 * (e.g. CAM playing CM in 4-3-3/4-4-2, CDM playing CM, LB/RB playing LM/RM wingback).
 */
export function isAdjacentRoleEquivalent(
  pos: string | null | undefined,
  slot: string | null | undefined
): boolean {
  if (!pos || !slot) return false;
  return pos === slot || Boolean(ADJACENT_ROLE_MAP[pos]?.includes(slot));
}

/**
 * Returns true if targetPos is invalid or already covered natively, via natural flank
 * equivalence, adjacent instinct, or the player's backup role.
 */
export function isRedundantClubTrainedRole(
  player: { position: string; backup_position?: string | null },
  targetPos: string | null | undefined
): boolean {
  if (!targetPos || targetPos === 'GK' || player.position === 'GK') return true;
  if (targetPos === player.position) return true;
  if (player.backup_position && targetPos === player.backup_position) return true;
  if (isNaturalWingEquivalent(player.position, targetPos)) return true;
  if (isAdjacentRoleEquivalent(player.position, targetPos)) return true;
  if (
    player.backup_position &&
    (isNaturalWingEquivalent(player.backup_position, targetPos) ||
      isAdjacentRoleEquivalent(player.backup_position, targetPos))
  ) {
    return true;
  }
  return false;
}

export const POSITION_COMPAT: Record<string, string[]> = {
  GK: ['GK'],
  CB: ['CB', 'CDM', 'LB', 'RB'],
  LB: ['LB', 'LM', 'LW', 'CM', 'CB'],
  RB: ['RB', 'RM', 'RW', 'CM', 'CB'],
  LM: ['LM', 'LW', 'LB', 'CM'],
  RM: ['RM', 'RW', 'RB', 'CM'],
  CDM: ['CDM', 'CM', 'CB'],
  CM: ['CM', 'CDM', 'CAM', 'LM', 'RM'],
  CAM: ['CAM', 'CM', 'LW', 'RW', 'ST'],
  LW: ['LW', 'LM', 'RW', 'CAM', 'ST'],
  RW: ['RW', 'RM', 'LW', 'CAM', 'ST'],
  ST: ['ST', 'CAM', 'LW', 'RW'],
};

export const STYLE_FORMS: Record<string, { in: string; out: string }> = {
  'Tiki-Taka': { in: '4-1-2-3', out: '4-5-1' },
  'Total Football': { in: '3-4-3', out: '5-2-3' },
  Possession: { in: '4-3-3', out: '4-1-4-1' },
  'Wing Play': { in: '4-2-3-1', out: '4-4-1-1' },
  'Long Ball': { in: '4-4-2', out: '4-5-1' },
  'Direct Football': { in: '4-2-2-2', out: '4-4-2' },
  Balanced: { in: '4-2-3-1', out: '4-4-2' },
  'Counter-Attack': { in: '4-3-3', out: '5-4-1' },
  'High Press': { in: '4-2-3-1', out: '4-1-3-2' },
  Gegenpress: { in: '4-3-3', out: '4-1-4-1' },
  'Park the Bus': { in: '4-5-1', out: '5-4-1' },
  Catenaccio: { in: '3-5-2', out: '5-3-2' },
  'Route One': { in: '4-4-2', out: '4-4-1-1' },
  'Vertical Tiki-Taka': { in: '4-2-1-3', out: '4-4-2 Diamond' },
  'Samba Football': { in: '4-2-2-2', out: '4-3-2-1' },
  'Fluid Counter': { in: '3-4-1-2', out: '5-2-2-1' },
  'Mid-Block Press': { in: '4-2-3-1', out: '4-4-1-1' },
  'Positional Play': { in: '4-1-2-3', out: '4-1-4-1' },
  'Low-Block Counter': { in: '4-4-2 Diamond', out: '5-4-1' },
  'Inverted Fullbacks': { in: '4-3-3', out: '4-3-2-1' },
};

export const STYLE_DNA_TENDENCY: Record<
  string,
  'Attacking' | 'Possession' | 'Balanced' | 'Pragmatic' | 'Defensive'
> = {
  'Tiki-Taka': 'Possession',
  Possession: 'Possession',
  'Vertical Tiki-Taka': 'Possession',
  'Positional Play': 'Possession',
  'Inverted Fullbacks': 'Possession',
  Gegenpress: 'Attacking',
  'High Press': 'Attacking',
  'Total Football': 'Attacking',
  'Wing Play': 'Attacking',
  'Samba Football': 'Attacking',
  Balanced: 'Balanced',
  'Mid-Block Press': 'Balanced',
  'Counter-Attack': 'Pragmatic',
  'Fluid Counter': 'Pragmatic',
  'Direct Football': 'Pragmatic',
  'Long Ball': 'Pragmatic',
  'Route One': 'Pragmatic',
  Catenaccio: 'Defensive',
  'Park the Bus': 'Defensive',
  'Low-Block Counter': 'Defensive',
};

export function deriveManagerTacticalDNA(
  playingStyle: string,
  preferredFormation: string,
  managerPreferredStyle?: string
): {
  primary_style: string;
  preferred_formation: string;
  mentality_tendency: 'Attacking' | 'Possession' | 'Balanced' | 'Pragmatic' | 'Defensive';
} {
  let tendency = STYLE_DNA_TENDENCY[playingStyle] || 'Balanced';
  if (tendency === 'Balanced' && managerPreferredStyle) {
    if (managerPreferredStyle === 'Attacking') tendency = 'Attacking';
    else if (managerPreferredStyle === 'Defensive') tendency = 'Defensive';
    else if (managerPreferredStyle === 'Pragmatic') tendency = 'Pragmatic';
  }
  return {
    primary_style: playingStyle || 'Balanced',
    preferred_formation: FORMATIONS[preferredFormation] ? preferredFormation : '4-3-3',
    mentality_tendency: tendency,
  };
}

export function classifyDnaFamily(
  dna: { mentality_tendency?: string; primary_style?: string } | undefined,
  fallbackManagerStyle?: string
): 'attacking_possession' | 'pragmatic_defensive' {
  const t = dna?.mentality_tendency || STYLE_DNA_TENDENCY[dna?.primary_style || ''] || 'Balanced';
  if (t === 'Attacking' || t === 'Possession') return 'attacking_possession';
  if (t === 'Pragmatic' || t === 'Defensive') return 'pragmatic_defensive';
  if (fallbackManagerStyle === 'Attacking' || fallbackManagerStyle === 'Youth-Focused') {
    return 'attacking_possession';
  }
  return 'pragmatic_defensive';
}

export function computeDeterministicAdaptability(
  name: string,
  reputation = 3.5,
  managerStyle?: string
): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  const jitter = ((Math.abs(hash) % 7) - 3);
  const styleBonus = managerStyle === 'Pragmatic' || managerStyle === 'Balanced' ? 2 : 0;
  const raw = Math.round(7 + reputation * 1.45 + styleBonus + jitter);
  return Math.max(1, Math.min(20, raw));
}

export function getAggressiveDnaShift(
  dnaFamily: 'attacking_possession' | 'pragmatic_defensive',
  currentInForm: string,
  primaryStyle: string
): {
  nextInForm: string;
  nextOutForm: string;
  nextStyle: string;
  mentalityLabel: string;
} {
  if (dnaFamily === 'attacking_possession') {
    const nextInForm =
      currentInForm === '4-3-3' || currentInForm === '4-1-2-3' || currentInForm === '4-2-1-3'
        ? '3-4-3'
        : currentInForm === '3-4-3'
        ? '4-2-4'
        : currentInForm === '4-2-3-1' || currentInForm === '4-5-1' || currentInForm === '4-1-4-1'
        ? '4-2-4'
        : '4-2-4';
    const nextStyle = [
      'Tiki-Taka',
      'Gegenpress',
      'High Press',
      'Total Football',
      'Samba Football',
      'Vertical Tiki-Taka',
      'Wing Play',
      'Positional Play',
      'Inverted Fullbacks',
    ].includes(primaryStyle)
      ? primaryStyle
      : 'High Press';
    return {
      nextInForm,
      nextOutForm: '4-1-4-1',
      nextStyle,
      mentalityLabel: 'All-Out Attack',
    };
  }
  // Pragmatic/Defensive managers shift to direct/long-ball pressure — NEVER sudden Tiki-Taka
  const nextInForm =
    currentInForm === '5-4-1' || currentInForm === '5-3-2' || currentInForm === '4-5-1' || currentInForm === '5-2-2-1'
      ? '4-4-2'
      : currentInForm === '4-4-2' || currentInForm === '4-4-1-1' || currentInForm === '4-4-2 Diamond'
      ? '4-2-4'
      : '4-2-4';
  const nextStyle =
    primaryStyle === 'Route One' || primaryStyle === 'Long Ball' ? primaryStyle : 'Direct Football';
  return {
    nextInForm,
    nextOutForm: '4-1-3-2',
    nextStyle,
    mentalityLabel: 'Direct Pressure',
  };
}

export function getProtectLeadDnaShift(
  dnaFamily: 'attacking_possession' | 'pragmatic_defensive',
  currentInForm: string,
  primaryStyle: string
): {
  nextInForm: string;
  nextOutForm: string;
  nextStyle: string;
  mentalityLabel: string;
} {
  if (dnaFamily === 'attacking_possession') {
    // Shift to Control / Keep-Ball (rather than 5-4-1 low block)
    const nextInForm =
      currentInForm === '3-4-3' || currentInForm === '4-2-4'
        ? '4-1-2-3'
        : currentInForm === '4-2-2-2'
        ? '4-2-3-1'
        : currentInForm;
    const nextStyle = ['Tiki-Taka', 'Possession', 'Vertical Tiki-Taka', 'Positional Play', 'Inverted Fullbacks'].includes(primaryStyle)
      ? primaryStyle
      : 'Possession';
    return {
      nextInForm,
      nextOutForm: '4-1-4-1',
      nextStyle,
      mentalityLabel: 'Control / Keep-Ball',
    };
  }
  // Pragmatic/Defensive managers lock down into 5-3-2 / 5-4-1 / 4-5-1 Park the Bus
  const nextInForm =
    currentInForm === '4-3-3' || currentInForm === '4-2-3-1' || currentInForm === '4-2-2-2'
      ? '4-5-1'
      : currentInForm === '3-5-2' || currentInForm === '4-4-2' || currentInForm === '4-4-2 Diamond'
      ? '5-3-2'
      : '5-4-1';
  return {
    nextInForm,
    nextOutForm: '5-4-1',
    nextStyle: 'Park the Bus',
    mentalityLabel: 'Park the Bus',
  };
}

export function getUnderdogPreMatchShift(
  dnaFamily: 'attacking_possession' | 'pragmatic_defensive',
  currentInForm: string,
  primaryStyle: string
): {
  nextInForm: string;
  nextOutForm: string;
  nextStyle: string;
  mentalityLabel: string;
} {
  if (dnaFamily === 'attacking_possession') {
    const nextInForm =
      currentInForm === '3-4-3' || currentInForm === '4-2-4'
        ? '4-2-3-1'
        : currentInForm === '4-3-3'
        ? '4-1-4-1'
        : currentInForm;
    return {
      nextInForm,
      nextOutForm: '4-5-1',
      nextStyle: primaryStyle === 'Tiki-Taka' ? 'Vertical Tiki-Taka' : 'Mid-Block Press',
      mentalityLabel: 'Compact Press',
    };
  }
  const nextInForm = currentInForm === '4-4-2' || currentInForm === '4-2-3-1' ? '5-3-2' : '5-2-2-1';
  return {
    nextInForm,
    nextOutForm: '5-4-1',
    nextStyle: 'Low-Block Counter',
    mentalityLabel: 'Compact Counter',
  };
}

export function getRedCardTenManFormation(
  dnaFamily: 'attacking_possession' | 'pragmatic_defensive',
  currentForm: string,
  sentOffPos: string
): string {
  if (sentOffPos === 'CB' || currentForm.startsWith('5-') || currentForm.startsWith('3-')) {
    return dnaFamily === 'attacking_possession' ? '4-3-2' : '5-3-1';
  }
  return dnaFamily === 'attacking_possession' ? '4-2-3' : '4-4-1';
}

export function normaliseStyleMod(mod: { att?: number; mid?: number; def?: number }): {
  att: number;
  mid: number;
  def: number;
} {
  const att = Number(mod.att ?? 0);
  const mid = Number(mod.mid ?? 0);
  const def = Number(mod.def ?? 0);
  const mean = (att + mid + def) / 3.0;
  return {
    att: Math.round((att - mean) * 1000) / 1000,
    mid: Math.round((mid - mean) * 1000) / 1000,
    def: Math.round((def - mean) * 1000) / 1000,
  };
}

const RAW_STYLE_MODS: Record<string, { att?: number; mid?: number; def?: number }> = {
  'Tiki-Taka': { mid: 3, def: -1 },
  'Total Football': { mid: 2, att: 1, def: 1 },
  Possession: { mid: 3, def: -1 },
  'Wing Play': { att: 2, def: -1 },
  'Long Ball': { att: 1, def: -1 },
  'Direct Football': { att: 2, mid: -2 },
  Balanced: {},
  'Counter-Attack': { def: 2, att: 1, mid: -2 },
  'High Press': { mid: 2, att: 1, def: -1 },
  Gegenpress: { mid: 3, att: 1, def: -1 },
  'Park the Bus': { def: 4, mid: -1, att: -3 },
  Catenaccio: { def: 3, mid: -1, att: -2 },
  'Route One': { att: 1, def: -1 },
  'Vertical Tiki-Taka': { mid: 2, att: 1 },
  'Samba Football': { att: 3, def: -2 },
  'Fluid Counter': { att: 1.5, def: 1.5, mid: -1 },
  'Mid-Block Press': { mid: 1.5, def: 1, att: -0.5 },
  'Positional Play': { mid: 2.5, att: 0.5, def: -0.5 },
  'Low-Block Counter': { def: 3, att: 0.5, mid: -2 },
  'Inverted Fullbacks': { mid: 2.5, att: 1, def: -1 },
};

export const STYLE_MODS: Record<string, { att: number; mid: number; def: number }> = Object.fromEntries(
  Object.entries(RAW_STYLE_MODS).map(([k, v]) => [k, normaliseStyleMod(v)])
);

export const DEFAULT_TACTICAL_PROFILE: TacticalProfile = {
  attackingWidth: 3,
  tempo: 3,
  passingDirectness: 3,
  defensiveLine: 3,
  pressingIntensity: 3,
  creativeFreedom: 3,
  timeWasting: 2,
  playOutOfDefence: true,
  workBallIntoBox: false,
  shootOnSight: false,
  hitEarlyCrosses: false,
  counterPress: false,
  counterAttack: false,
  lowBlock: false,
  preventShortGkDistribution: false,
  offsideTrap: false,
  runAtDefence: false,
  overlapUnderlap: false,
};

export const STYLE_PROFILES: Record<string, TacticalProfile> = {
  'Tiki-Taka': {
    attackingWidth: 3, tempo: 2, passingDirectness: 1, defensiveLine: 4, pressingIntensity: 5, creativeFreedom: 4, timeWasting: 1,
    playOutOfDefence: true, workBallIntoBox: true, shootOnSight: false, hitEarlyCrosses: false, counterPress: true, counterAttack: false, lowBlock: false, preventShortGkDistribution: true, offsideTrap: true, runAtDefence: false, overlapUnderlap: true,
  },
  'Total Football': {
    attackingWidth: 4, tempo: 4, passingDirectness: 2, defensiveLine: 4, pressingIntensity: 4, creativeFreedom: 5, timeWasting: 1,
    playOutOfDefence: true, workBallIntoBox: true, shootOnSight: false, hitEarlyCrosses: false, counterPress: true, counterAttack: true, lowBlock: false, preventShortGkDistribution: true, offsideTrap: true, runAtDefence: true, overlapUnderlap: true,
  },
  Possession: {
    attackingWidth: 3, tempo: 2, passingDirectness: 1, defensiveLine: 4, pressingIntensity: 3, creativeFreedom: 3, timeWasting: 2,
    playOutOfDefence: true, workBallIntoBox: true, shootOnSight: false, hitEarlyCrosses: false, counterPress: true, counterAttack: false, lowBlock: false, preventShortGkDistribution: false, offsideTrap: false, runAtDefence: false, overlapUnderlap: true,
  },
  'Wing Play': {
    attackingWidth: 5, tempo: 3, passingDirectness: 3, defensiveLine: 3, pressingIntensity: 3, creativeFreedom: 3, timeWasting: 2,
    playOutOfDefence: true, workBallIntoBox: false, shootOnSight: false, hitEarlyCrosses: true, counterPress: false, counterAttack: true, lowBlock: false, preventShortGkDistribution: false, offsideTrap: false, runAtDefence: true, overlapUnderlap: true,
  },
  'Long Ball': {
    attackingWidth: 4, tempo: 4, passingDirectness: 5, defensiveLine: 2, pressingIntensity: 2, creativeFreedom: 2, timeWasting: 3,
    playOutOfDefence: false, workBallIntoBox: false, shootOnSight: true, hitEarlyCrosses: true, counterPress: false, counterAttack: true, lowBlock: false, preventShortGkDistribution: false, offsideTrap: false, runAtDefence: false, overlapUnderlap: false,
  },
  'Direct Football': {
    attackingWidth: 3, tempo: 4, passingDirectness: 4, defensiveLine: 3, pressingIntensity: 3, creativeFreedom: 2, timeWasting: 2,
    playOutOfDefence: false, workBallIntoBox: false, shootOnSight: true, hitEarlyCrosses: true, counterPress: false, counterAttack: true, lowBlock: false, preventShortGkDistribution: false, offsideTrap: false, runAtDefence: true, overlapUnderlap: false,
  },
  Balanced: { ...DEFAULT_TACTICAL_PROFILE },
  'Counter-Attack': {
    attackingWidth: 2, tempo: 4, passingDirectness: 4, defensiveLine: 2, pressingIntensity: 2, creativeFreedom: 2, timeWasting: 3,
    playOutOfDefence: false, workBallIntoBox: false, shootOnSight: true, hitEarlyCrosses: true, counterPress: false, counterAttack: true, lowBlock: true, preventShortGkDistribution: false, offsideTrap: false, runAtDefence: true, overlapUnderlap: false,
  },
  'High Press': {
    attackingWidth: 4, tempo: 4, passingDirectness: 3, defensiveLine: 5, pressingIntensity: 5, creativeFreedom: 3, timeWasting: 1,
    playOutOfDefence: true, workBallIntoBox: false, shootOnSight: false, hitEarlyCrosses: false, counterPress: true, counterAttack: true, lowBlock: false, preventShortGkDistribution: true, offsideTrap: true, runAtDefence: true, overlapUnderlap: true,
  },
  Gegenpress: {
    attackingWidth: 4, tempo: 5, passingDirectness: 3, defensiveLine: 5, pressingIntensity: 5, creativeFreedom: 3, timeWasting: 1,
    playOutOfDefence: true, workBallIntoBox: false, shootOnSight: true, hitEarlyCrosses: false, counterPress: true, counterAttack: true, lowBlock: false, preventShortGkDistribution: true, offsideTrap: true, runAtDefence: true, overlapUnderlap: true,
  },
  'Park the Bus': {
    attackingWidth: 1, tempo: 1, passingDirectness: 4, defensiveLine: 1, pressingIntensity: 1, creativeFreedom: 1, timeWasting: 5,
    playOutOfDefence: false, workBallIntoBox: false, shootOnSight: false, hitEarlyCrosses: false, counterPress: false, counterAttack: false, lowBlock: true, preventShortGkDistribution: false, offsideTrap: false, runAtDefence: false, overlapUnderlap: false,
  },
  Catenaccio: {
    attackingWidth: 2, tempo: 2, passingDirectness: 4, defensiveLine: 1, pressingIntensity: 2, creativeFreedom: 1, timeWasting: 4,
    playOutOfDefence: false, workBallIntoBox: false, shootOnSight: false, hitEarlyCrosses: false, counterPress: false, counterAttack: true, lowBlock: true, preventShortGkDistribution: false, offsideTrap: false, runAtDefence: false, overlapUnderlap: false,
  },
  'Route One': {
    attackingWidth: 3, tempo: 5, passingDirectness: 5, defensiveLine: 2, pressingIntensity: 2, creativeFreedom: 1, timeWasting: 3,
    playOutOfDefence: false, workBallIntoBox: false, shootOnSight: true, hitEarlyCrosses: true, counterPress: false, counterAttack: true, lowBlock: false, preventShortGkDistribution: false, offsideTrap: false, runAtDefence: false, overlapUnderlap: false,
  },
  'Vertical Tiki-Taka': {
    attackingWidth: 3, tempo: 4, passingDirectness: 2, defensiveLine: 4, pressingIntensity: 4, creativeFreedom: 4, timeWasting: 1,
    playOutOfDefence: true, workBallIntoBox: true, shootOnSight: false, hitEarlyCrosses: false, counterPress: true, counterAttack: true, lowBlock: false, preventShortGkDistribution: true, offsideTrap: true, runAtDefence: true, overlapUnderlap: false,
  },
  'Samba Football': {
    attackingWidth: 4, tempo: 4, passingDirectness: 2, defensiveLine: 4, pressingIntensity: 3, creativeFreedom: 5, timeWasting: 1,
    playOutOfDefence: true, workBallIntoBox: false, shootOnSight: true, hitEarlyCrosses: false, counterPress: false, counterAttack: true, lowBlock: false, preventShortGkDistribution: false, offsideTrap: false, runAtDefence: true, overlapUnderlap: true,
  },
  'Fluid Counter': {
    attackingWidth: 4, tempo: 4, passingDirectness: 4, defensiveLine: 2, pressingIntensity: 3, creativeFreedom: 4, timeWasting: 2,
    playOutOfDefence: true, workBallIntoBox: false, shootOnSight: false, hitEarlyCrosses: true, counterPress: false, counterAttack: true, lowBlock: false, preventShortGkDistribution: false, offsideTrap: false, runAtDefence: true, overlapUnderlap: true,
  },
  'Mid-Block Press': {
    attackingWidth: 3, tempo: 3, passingDirectness: 3, defensiveLine: 3, pressingIntensity: 4, creativeFreedom: 2, timeWasting: 2,
    playOutOfDefence: true, workBallIntoBox: false, shootOnSight: false, hitEarlyCrosses: false, counterPress: true, counterAttack: true, lowBlock: false, preventShortGkDistribution: true, offsideTrap: false, runAtDefence: false, overlapUnderlap: false,
  },
  'Positional Play': {
    attackingWidth: 4, tempo: 2, passingDirectness: 1, defensiveLine: 4, pressingIntensity: 4, creativeFreedom: 3, timeWasting: 1,
    playOutOfDefence: true, workBallIntoBox: true, shootOnSight: false, hitEarlyCrosses: false, counterPress: true, counterAttack: false, lowBlock: false, preventShortGkDistribution: true, offsideTrap: true, runAtDefence: false, overlapUnderlap: true,
  },
  'Low-Block Counter': {
    attackingWidth: 2, tempo: 3, passingDirectness: 5, defensiveLine: 1, pressingIntensity: 1, creativeFreedom: 2, timeWasting: 4,
    playOutOfDefence: false, workBallIntoBox: false, shootOnSight: false, hitEarlyCrosses: true, counterPress: false, counterAttack: true, lowBlock: true, preventShortGkDistribution: false, offsideTrap: false, runAtDefence: true, overlapUnderlap: false,
  },
  'Inverted Fullbacks': {
    attackingWidth: 3, tempo: 3, passingDirectness: 2, defensiveLine: 4, pressingIntensity: 4, creativeFreedom: 4, timeWasting: 1,
    playOutOfDefence: true, workBallIntoBox: true, shootOnSight: false, hitEarlyCrosses: false, counterPress: true, counterAttack: false, lowBlock: false, preventShortGkDistribution: true, offsideTrap: true, runAtDefence: true, overlapUnderlap: false,
  },
};

export function getTacticalProfile(styleName?: string | null): TacticalProfile {
  if (styleName && STYLE_PROFILES[styleName]) return STYLE_PROFILES[styleName];
  return STYLE_PROFILES.Balanced;
}

export function registerCustomFormation(name: string, slots: string[]): void {
  FORMATIONS[name] = slots;
}

export function registerCustomTacticalStyle(
  name: string,
  mod: { att?: number; mid?: number; def?: number },
  forms?: { in: string; out: string },
  profile?: Partial<TacticalProfile>
): void {
  STYLE_MODS[name] = normaliseStyleMod(mod);
  if (forms) STYLE_FORMS[name] = forms;
  if (profile) {
    const base = STYLE_PROFILES[name] || DEFAULT_TACTICAL_PROFILE;
    STYLE_PROFILES[name] = {
      ...base,
      attackingWidth: profile.attackingWidth ?? base.attackingWidth,
      tempo: profile.tempo ?? base.tempo,
      passingDirectness: profile.passingDirectness ?? base.passingDirectness,
      defensiveLine: profile.defensiveLine ?? base.defensiveLine,
      pressingIntensity: profile.pressingIntensity ?? base.pressingIntensity,
      creativeFreedom: profile.creativeFreedom ?? base.creativeFreedom,
      timeWasting: profile.timeWasting ?? base.timeWasting,
      playOutOfDefence: profile.playOutOfDefence ?? base.playOutOfDefence,
      workBallIntoBox: profile.workBallIntoBox ?? base.workBallIntoBox,
      shootOnSight: profile.shootOnSight ?? base.shootOnSight,
      hitEarlyCrosses: profile.hitEarlyCrosses ?? base.hitEarlyCrosses,
      counterPress: profile.counterPress ?? base.counterPress,
      counterAttack: profile.counterAttack ?? base.counterAttack,
      lowBlock: profile.lowBlock ?? base.lowBlock,
      preventShortGkDistribution: profile.preventShortGkDistribution ?? base.preventShortGkDistribution,
      offsideTrap: profile.offsideTrap ?? base.offsideTrap,
      runAtDefence: profile.runAtDefence ?? base.runAtDefence,
      overlapUnderlap: profile.overlapUnderlap ?? base.overlapUnderlap,
    };
  }
}

const BASE_FORMATIONS_SNAPSHOT: Record<string, string[]> = Object.fromEntries(
  Object.entries(FORMATIONS).map(([k, v]) => [k, [...v]])
);
const BASE_STYLE_FORMS_SNAPSHOT: Record<string, { in: string; out: string }> = Object.fromEntries(
  Object.entries(STYLE_FORMS).map(([k, v]) => [k, { ...v }])
);
const BASE_STYLE_MODS_SNAPSHOT: Record<string, { att: number; mid: number; def: number }> = Object.fromEntries(
  Object.entries(STYLE_MODS).map(([k, v]) => [k, { ...v }])
);
const BASE_STYLE_PROFILES_SNAPSHOT: Record<string, TacticalProfile> = Object.fromEntries(
  Object.entries(STYLE_PROFILES).map(([k, v]) => [k, { ...v }])
);

/**
 * Restores global tactical and formation registries back to built-in engine defaults
 * so Sandbox custom databases never bleed into standard worlds.
 */
export function resetCustomRegistries(): void {
  for (const key of Object.keys(FORMATIONS)) delete FORMATIONS[key];
  for (const [k, v] of Object.entries(BASE_FORMATIONS_SNAPSHOT)) FORMATIONS[k] = [...v];

  for (const key of Object.keys(STYLE_FORMS)) delete STYLE_FORMS[key];
  for (const [k, v] of Object.entries(BASE_STYLE_FORMS_SNAPSHOT)) STYLE_FORMS[k] = { ...v };

  for (const key of Object.keys(STYLE_MODS)) delete STYLE_MODS[key];
  for (const [k, v] of Object.entries(BASE_STYLE_MODS_SNAPSHOT)) STYLE_MODS[k] = { ...v };

  for (const key of Object.keys(STYLE_PROFILES)) delete STYLE_PROFILES[key];
  for (const [k, v] of Object.entries(BASE_STYLE_PROFILES_SNAPSHOT)) STYLE_PROFILES[k] = { ...v };
}

export const GEN_STYLE_MODS: Record<string, Record<string, number>> = {
  'Tiki-Taka': { Passing: 5, Technique: 5, Vision: 4, Tempo: 3, Dribbling: 2, Off_the_Ball: 3, Positioning: 2, Pace: -3 },
  'Counter-Attack': { Pace: 5, Acceleration: 5, Finishing: 3, Composure: 2, Off_the_Ball: 4, Positioning: 2, Passing: -2, Vision: -3 },
  'High Press': { Stamina: 5, Workrate: 5, Aggression: 5, Tackling: 2, Pace: 2, Composure: -2 },
  Possession: { Passing: 4, Vision: 3, Technique: 3, Dribbling: 2, Tempo: 2, Off_the_Ball: 2, Positioning: 2 },
  'Direct Football': { Longshots: 4, Heading: 3, Finishing: 3, Workrate: 2, Passing: -3, Technique: -3, Flair: -2 },
  Gegenpress: { Stamina: 4, Workrate: 5, Aggression: 4, Tackling: 3, Pace: 2, Technique: -1 },
  'Wing Play': { Crossing: 5, Pace: 3, Dribbling: 3, Off_the_Ball: 3, Heading: -2 },
  'Total Football': { Passing: 2, Vision: 2, Technique: 2, Dribbling: 2, Pace: 2, Stamina: 2, Workrate: 3, Off_the_Ball: 2, Positioning: 2 },
  'Park the Bus': { Tackling: 5, Positioning: 5, Composure: 3, Aggression: 2, Pace: -3, Finishing: -3, Flair: -3 },
  'Long Ball': { Heading: 5, Jumping_Reach: 3, Longshots: 2, Positioning: 2, Passing: -3, Technique: -2 },
  Balanced: {},
  Catenaccio: { Tackling: 4, Positioning: 5, Composure: 3, Heading: 2, Pace: -2, Flair: -2 },
  'Route One': { Heading: 4, Jumping_Reach: 4, Finishing: 3, Workrate: 2, Technique: -3, Vision: -2 },
  'Vertical Tiki-Taka': { Passing: 4, Vision: 3, Finishing: 3, Pace: 2, Off_the_Ball: 4 },
  'Samba Football': { Dribbling: 5, Flair: 5, Technique: 4, Finishing: 2, Off_the_Ball: 3, Tackling: -3 },
  'Fluid Counter': { Pace: 4, Acceleration: 4, Vision: 3, Passing: 2, Composure: 2, Off_the_Ball: 3 },
  'Mid-Block Press': { Stamina: 4, Workrate: 4, Tackling: 3, Positioning: 3, Passing: 2, Composure: 2 },
  'Positional Play': { Passing: 5, Vision: 5, Technique: 4, Composure: 3, Positioning: 4, Off_the_Ball: 3 },
  'Low-Block Counter': { Tackling: 4, Positioning: 4, Composure: 3, Pace: 4, Heading: 2, Flair: -2 },
  'Inverted Fullbacks': { Passing: 4, Technique: 3, Vision: 3, Stamina: 3, Positioning: 3, Workrate: 2, Crossing: -2 },
};

export const SQUAD_POSITIONS = [
  'GK', 'GK', 'CB', 'CB', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CM',
  'CAM', 'LW', 'RW', 'ST', 'ST', 'CB', 'CM', 'CAM', 'LW', 'ST',
];

export const SQUAD_POSITIONS_20 = [
  'GK', 'GK', 'CB', 'CB', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CM',
  'CAM', 'LW', 'RW', 'ST', 'ST', 'CB', 'CM', 'CAM', 'LW', 'RW',
];
export const SQUAD_POSITIONS_21 = [...SQUAD_POSITIONS_20, 'CB'];

export const PHYSICAL_ATTRS = new Set(['Pace', 'Acceleration', 'Stamina', 'Jumping_Reach']);
export const FAST_DECLINE_ATTRS = new Set([
  'Stamina',
  'Tempo',
  'Pace',
  'Acceleration',
  'Dribbling',
  'Workrate',
]);
export const NON_DEV_ATTRS = new Set(['Moral']);
export const GK_ATTRS = new Set([
  'Goalkeeping',
  'Punching_Tendency',
  'Rushing_Out_Tendency',
  'Reflexes',
]);
export const GEN_GK_ATTRS = new Set([
  'Goalkeeping',
  'Punching_Tendency',
  'Rushing_Out_Tendency',
  'Reflexes',
  'Jumping_Reach',
  'Composure',
  'Aggression',
  'Stamina',
]);
export const BACKUP_POSITION_MAP: Record<string, string[]> = {
  GK: [],
  CB: ['CDM', 'RB', 'LB'],
  LB: ['LM', 'CB', 'RB'],
  RB: ['RM', 'CB', 'LB'],
  CDM: ['CM', 'CB'],
  CM: ['CDM', 'CAM', 'LM', 'RM'],
  CAM: ['CM', 'LW', 'RW', 'ST'],
  LM: ['LW', 'CM', 'LB'],
  RM: ['RW', 'CM', 'RB'],
  LW: ['RW', 'LM', 'CAM', 'ST'],
  RW: ['LW', 'RM', 'CAM', 'ST'],
  ST: ['LW', 'RW', 'CAM'],
};

export const HEIGHT_RANGE: Record<string, [number, number]> = {
  GK: [188, 203],
  CB: [180, 198],
  ST: [175, 195],
  LB: [170, 188],
  RB: [170, 188],
  CDM: [175, 190],
  CM: [172, 188],
  CAM: [168, 185],
  LW: [165, 185],
  RW: [165, 185],
  LM: [165, 185],
  RM: [165, 185],
};

export const FIRST_NAMES = [
  'Liam', 'Noah', 'Lucas', 'Mateo', 'Leo', 'Gabriel', 'Julian', 'Sebastien', 'Dante', 'Kai',
  'Nico', 'Tariq', 'Zander', 'Emil', 'Kasper', 'Felix', 'Jonas', 'Hugo', 'Rafael', 'Esteban',
  'Callum', 'Declan', 'Kieran', 'Arthur', 'Bastien', 'Clement', 'Maximilian', 'Lukas', 'Timo', 'Soren',
  'Henrik', 'Kenji', 'Zlatko', 'Milo', 'Bastian', 'Antoine', 'Victor', 'Adrian', 'Roman', 'Ivan',
  'Matteo', 'Lorenzo', 'Enzo', 'Marco', 'Thiago', 'Diego', 'Santiago', 'Rodrigo', 'Pablo', 'Alvaro',
  'Carlos', 'Javier', 'Andres', 'Pedro', 'Joaquin', 'Youssef', 'Omar', 'Karim', 'Rayan', 'Idris',
  'Ibrahima', 'Moussa', 'Adama', 'Malik', 'Jamal', 'Ethan', 'Marcus', 'Tyler', 'Jordan', 'Brandon',
  'Aiden', 'Dylan', 'Mason', 'Logan', 'Ryan', 'Oscar', 'Elias', 'Adam', 'Erik', 'Nils',
  'Pierre', 'Thomas', 'Alexandre', 'Baptiste', 'Gael', 'Remy', 'Mathis', 'Nicolas', 'Damien', 'Dorian',
  'Lorenz', 'Benedikt', 'Tom', 'Alex', 'Kwame', 'Kofi', 'Chidi', 'Emeka', 'Tunde', 'Kwesi',
  'Ayo', 'Femi', 'Sekou', 'Akira', 'Haruto', 'Ren', 'Sota', 'Yuki', 'Kaito', 'Min-jun',
  'Ji-ho', 'Seo-jun', 'Ansel', 'Emre', 'Kerem', 'Berk', 'Tarik', 'Aurel', 'Ciprian', 'Vlad',
  'Marek', 'Pavel', 'Jiri', 'Dusan', 'Milos', 'Rastko', 'Nikola', 'Vuk', 'Luka', 'Stefan',
];

export const LAST_NAMES = [
  'Silva', 'Vance', 'Fontaine', 'Bouchard', 'Sterling', 'Moreau', 'Gallagher', 'Petrov', 'Lindemann', 'Becker',
  'Weber', 'Novak', 'Kovacic', 'Okafor', 'Alvarez', 'Delacroix', 'Beaumont', 'Mercer', 'Thorne', 'Blackwell',
  'Richter', 'Sommer', 'Wagner', 'Rossi', 'Moretti', 'Costa', 'Navarro', 'Laurent', 'Garnier', 'Bernard',
  'Hayes', 'Brooks', 'Pendelton', 'Reid', 'Ruiz', 'Sanchez', 'Werner', 'Koster', 'Wirtz', 'Brandt',
  'Krueger', 'Hoffmann', 'Wolf', 'Lindholm', 'Kensington', 'Valmont', 'Gomez', 'Mendes', 'Dias', 'Verratti',
  'Marchetti', 'Bianchi', 'Romano', 'Ferraro', 'Castro', 'Hernandez', 'Morales', 'Vega', 'Fuentes', 'Reyes',
  'Toure', 'Diallo', 'Traoré', 'Sarr', 'Ndoye', 'Gueye', 'Camara', 'Koné', 'Bamba', 'Yilmaz',
  'Demir', 'Kaya', 'Ozturk', 'Aksoy', 'Ivanov', 'Kuznetsov', 'Popov', 'Volkov', 'Sokolov', 'Larsen',
  'Berg', 'Nilsson', 'Eriksen', 'Dahl', 'Jansen', 'Visser', 'Bakker', 'Meyer', 'Schmid', 'Fischer',
  'Huber', 'Bauer', 'Keller', 'Neumann', 'Zimmer', 'Hartmann', 'Klein', 'Schulz', 'Behrens', 'Krause',
  'Mensah', 'Owusu', 'Asante', 'Boateng', 'Appiah', 'Acheampong', 'Agyemang', 'Sarpong', 'Addo', 'Nakamura',
  'Tanaka', 'Suzuki', 'Yamamoto', 'Watanabe', 'Ito', 'Kobayashi', 'Kato', 'Yoshida', 'Sato', 'Kim',
  'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Cho', 'Yoon', 'Jang', 'Lim', 'Marinov',
  'Dimitrov', 'Georgiev', 'Stoyanov', 'Iliev', 'Angelov', 'Todorov', 'Kovac', 'Horvat', 'Babic',
];

export const NAME_GROUPS: Record<string, string[]> = {
  ENG: [
    'Liam', 'Noah', 'Lucas', 'Mateo', 'Leo', 'Callum', 'Declan', 'Kieran', 'Arthur', 'Ethan',
    'Marcus', 'Tyler', 'Jordan', 'Brandon', 'Aiden', 'Dylan', 'Mason', 'Logan', 'Ryan', 'Oscar',
    'Hayes', 'Brooks', 'Pendelton', 'Reid', 'Mercer', 'Thorne', 'Blackwell', 'Kensington',
  ],
  FRA: [
    'Sebastien', 'Bastien', 'Clement', 'Antoine', 'Victor', 'Adrian', 'Pierre', 'Thomas',
    'Alexandre', 'Baptiste', 'Gael', 'Remy', 'Mathis', 'Nicolas', 'Damien', 'Dorian',
    'Fontaine', 'Bouchard', 'Moreau', 'Delacroix', 'Beaumont', 'Laurent', 'Garnier', 'Bernard', 'Valmont',
  ],
  GER: [
    'Emil', 'Kasper', 'Felix', 'Jonas', 'Lukas', 'Timo', 'Soren', 'Henrik', 'Nils', 'Lorenz',
    'Benedikt', 'Maximilian', 'Bastian', 'Lindemann', 'Becker', 'Weber', 'Richter', 'Sommer',
    'Wagner', 'Werner', 'Koster', 'Wirtz', 'Brandt', 'Krueger', 'Hoffmann', 'Wolf', 'Lindholm',
    'Jansen', 'Visser', 'Bakker', 'Meyer', 'Schmid', 'Fischer', 'Huber', 'Bauer', 'Keller',
    'Neumann', 'Zimmer', 'Hartmann', 'Klein', 'Schulz', 'Behrens', 'Krause',
  ],
  ESP: [
    'Diego', 'Santiago', 'Rodrigo', 'Pablo', 'Alvaro', 'Carlos', 'Javier', 'Andres', 'Pedro',
    'Joaquin', 'Alvarez', 'Costa', 'Navarro', 'Ruiz', 'Sanchez', 'Gomez', 'Mendes', 'Dias',
    'Castro', 'Hernandez', 'Morales', 'Vega', 'Fuentes', 'Reyes', 'Thiago',
  ],
  ITA: [
    'Matteo', 'Lorenzo', 'Enzo', 'Marco', 'Ivan', 'Rossi', 'Moretti', 'Marchetti', 'Bianchi',
    'Romano', 'Ferraro', 'Verratti',
  ],
  AFR: [
    'Tariq', 'Youssef', 'Omar', 'Karim', 'Rayan', 'Idris', 'Ibrahima', 'Moussa', 'Adama', 'Malik',
    'Kwame', 'Kofi', 'Chidi', 'Emeka', 'Tunde', 'Kwesi', 'Ayo', 'Femi', 'Sekou', 'Toure',
    'Diallo', 'Traoré', 'Sarr', 'Ndoye', 'Gueye', 'Camara', 'Koné', 'Bamba', 'Mensah', 'Owusu',
    'Asante', 'Boateng', 'Appiah', 'Acheampong', 'Agyemang', 'Sarpong', 'Addo', 'Okafor',
    'Yilmaz', 'Demir', 'Kaya', 'Ozturk', 'Aksoy',
  ],
  ASI: [
    'Kenji', 'Akira', 'Haruto', 'Ren', 'Sota', 'Yuki', 'Kaito', 'Min-jun', 'Ji-ho', 'Seo-jun',
    'Nakamura', 'Tanaka', 'Suzuki', 'Yamamoto', 'Watanabe', 'Ito', 'Kobayashi', 'Kato', 'Yoshida',
    'Sato', 'Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Cho', 'Yoon', 'Jang', 'Lim',
  ],
  EAS: [
    'Zlatko', 'Milo', 'Roman', 'Ivan', 'Aurel', 'Ciprian', 'Vlad', 'Marek', 'Pavel', 'Jiri',
    'Dusan', 'Milos', 'Rastko', 'Nikola', 'Vuk', 'Luka', 'Stefan', 'Petrov', 'Novak', 'Kovacic',
    'Marinov', 'Dimitrov', 'Georgiev', 'Stoyanov', 'Iliev', 'Angelov', 'Todorov', 'Kovac',
    'Horvat', 'Babic', 'Ivanov', 'Kuznetsov', 'Popov', 'Volkov', 'Sokolov',
  ],
};

export const OUTFIELD_TRAITS = [
  'Clinical Finisher',
  'Big-Game Clutch',
  'Finesse Shot',
  'Long-Range Cannon',
  'Killer Through-Balls',
  'Dribble Wizard',
  'Set-Piece Specialist',
  'Aerial Titan',
  'Ball-Playing Defender',
  'Hard Tackler',
  'Engine Room',
  'Speed Merchant',
  'Pressing Monster',
  'Injury Prone',
  'Captain Material',
];

export const GK_TRAITS = [
  'Sweeper Keeper',
  'Penalty Saver',
  'One-on-One Wall',
  'Commanding Presence',
  'Reflex Cat',
  'Long Thrower',
  'Big-Game Clutch',
];

export const STADIUM_NAMES = [
  'The Crucible', 'Fortress', 'Park', 'Arena', 'Stadium', 'Grounds',
  'Coliseum', 'Bowl', 'Field', 'Meadow', 'Hall', 'Yard',
];

export const MANAGER_FIRST = [
  'Arsène', 'Jürgen', 'Pep', 'Carlo', 'José', 'Diego', 'Didier', 'Marcelo',
  'Mauricio', 'Thomas', 'Unai', 'Rafa', 'Ralf', 'Luis', 'Roberto', 'Fabio', 'Nuno', 'Zinedine',
  'Mikel', 'Xabi', 'Simone', 'Antonio', 'Luciano', 'Hans-Dieter', 'Julian', 'Oliver',
  'Gareth', 'Eddie', 'Graham', 'Marco', 'Gian Piero', 'Massimiliano', 'Claudio', 'Sérgio',
  'Rúben', 'Christophe', 'Bruno', 'Franck', 'Ernesto', 'Marcelino', 'Imanol', 'Vincenzo',
];

export const MANAGER_LAST = [
  'Wenger', 'Klopp', 'Guardiola', 'Ancelotti', 'Mourinho', 'Simeone', 'Deschamps', 'Bielsa',
  'Pochettino', 'Tuchel', 'Emery', 'Benítez', 'Rangnick', 'Enrique', 'Martínez', 'Capello', 'Espírito', 'Zidane',
  'Arteta', 'Alonso', 'Inzaghi', 'Conte', 'Spalletti', 'Flick', 'Nagelsmann', 'Glasner',
  'Southgate', 'Howe', 'Potter', 'Silva', 'Gasperini', 'Allegri', 'Ranieri', 'Conceição',
  'Amorim', 'Galtier', 'Genesio', 'Haise', 'Valverde', 'García', 'Alguacil', 'Italiano',
];

export const MANAGER_STYLES = ['Attacking', 'Defensive', 'Balanced', 'Youth-Focused', 'Pragmatic'];

export const CLUB_COLORS: Record<string, [string, string]> = {
  red: ['#C8102E', '#A00D25'],
  blue: ['#0033A0', '#002266'],
  green: ['#009A44', '#00702F'],
  white: ['#F5F5F5', '#D9D9D9'],
  black: ['#1A1A1A', '#0D0D0D'],
  gold: ['#F2A900', '#C48700'],
  purple: ['#5B2C6F', '#3F1E4F'],
  orange: ['#FF6B00', '#CC5500'],
};

export const ROLE_BASE_OVR: Record<string, [number, number]> = {
  Generational: [95, 99],
  Star: [89, 93],
  Important: [84, 88],
  Starting: [79, 83],
  Squad: [73, 78],
  Fringe: [65, 72],
};

export const AGE_BY_ROLE: Record<string, [number, number]> = {
  Generational: [16, 19],
  Star: [24, 31],
  Important: [23, 30],
  Starting: [22, 30],
  Squad: [20, 28],
  Fringe: [18, 23],
};

export const POTENTIAL_GAP_BY_ROLE: Record<string, [number, number]> = {
  Generational: [8, 18],
  Star: [2, 6],
  Important: [3, 8],
  Starting: [4, 9],
  Squad: [5, 12],
  Fringe: [6, 15],
};

export const POSITION_WEIGHT: Record<string, number> = {
  ST: 1.0,
  CF: 1.0,
  LW: 1.0,
  RW: 1.0,
  CAM: 0.95,
  LM: 0.88,
  RM: 0.88,
  CM: 0.82,
  CDM: 0.82,
  LB: 0.72,
  RB: 0.72,
  LWB: 0.72,
  RWB: 0.72,
  CB: 0.68,
  GK: 0.6,
};

export const CUP_PRESTIGE: Record<string, number> = {
  CHAMPION: 9.0,
  'RUNNER-UP': 6.0,
  SF: 4.5,
  QF: 2.5,
  R16: 1.0,
  R32: 0.3,
  R64: 0.1,
  GROUP: 0.0,
};

export const CHAMPIONS_CUP_PRESTIGE: Record<string, number> = {
  WINNER: 8.0,
  'RUNNER-UP': 5.0,
  SEMIFINAL: 3.2,
  GROUP_WINNER: 1.6,
  GROUP: 0.4,
};

export const SECOND_CHAMPIONS_CUP_PRESTIGE: Record<string, number> = {
  WINNER: 1.6,
  'RUNNER-UP': 1.0,
  SEMIFINAL: 0.6,
  GROUP_WINNER: 0.3,
  GROUP: 0.1,
};

export const LEAGUE_POSITION_PRESTIGE: Record<number, number> = {
  1: 4.0,
  2: 2.0,
  3: 1.0,
  4: 0.5,
};

export const REQUIRED_ATTRS = [
  'Finishing', 'Longshots', 'Dribbling', 'Technique', 'Flair', 'Composure', 'Aggression',
  'Tackling', 'Pace', 'Acceleration', 'Stamina', 'Goalkeeping', 'Punching_Tendency',
  'Rushing_Out_Tendency', 'Jumping_Reach', 'Heading', 'Vision', 'Crossing', 'Passing', 'Tempo',
  'Positioning', 'Workrate', 'Off_the_Ball', 'Reflexes', 'Moral',
];

export const ATTRIBUTE_GROUPS: Array<{ title: string; keys: Array<{ key: string; label: string }> }> = [
  {
    title: 'Attacking & Finishing',
    keys: [
      { key: 'Finishing', label: 'Finishing' },
      { key: 'Off_the_Ball', label: 'Off the Ball' },
      { key: 'Longshots', label: 'Longshots' },
      { key: 'Heading', label: 'Heading' },
      { key: 'Flair', label: 'Flair' },
      { key: 'Composure', label: 'Composure' },
    ],
  },
  {
    title: 'Playmaking & Technical',
    keys: [
      { key: 'Passing', label: 'Passing' },
      { key: 'Vision', label: 'Vision' },
      { key: 'Technique', label: 'Technique' },
      { key: 'Dribbling', label: 'Dribbling' },
      { key: 'Crossing', label: 'Crossing' },
      { key: 'Tempo', label: 'Tempo' },
    ],
  },
  {
    title: 'Defending, Physical & Mental',
    keys: [
      { key: 'Tackling', label: 'Tackling' },
      { key: 'Positioning', label: 'Positioning' },
      { key: 'Workrate', label: 'Workrate' },
      { key: 'Aggression', label: 'Aggression' },
      { key: 'Pace', label: 'Pace' },
      { key: 'Acceleration', label: 'Acceleration' },
      { key: 'Stamina', label: 'Stamina' },
      { key: 'Jumping_Reach', label: 'Jumping Reach' },
      { key: 'Moral', label: 'Moral' },
    ],
  },
  {
    title: 'Goalkeeping',
    keys: [
      { key: 'Goalkeeping', label: 'Goalkeeping' },
      { key: 'Reflexes', label: 'Reflexes' },
      { key: 'Punching_Tendency', label: 'Punching' },
      { key: 'Rushing_Out_Tendency', label: 'Rushing Out' },
    ],
  },
];

export interface HistoricDerbyDef {
  clubs: [string, string];
  label: string;
  intensity: number; // 55..98
  reason: string;
}

export const HISTORIC_DERBIES: HistoricDerbyDef[] = [
  // RPL & RPL2 (Heritage Isles)
  { clubs: ['Clarence House', 'Highgrove Park'], label: 'Royal Heritage Clasico', intensity: 94, reason: 'Historic estate rivalry contesting Heritage Premier supremacy.' },
  { clubs: ['Glamis Castle', 'Stirling Castle'], label: 'Scottish Highland Derby', intensity: 88, reason: 'Cross-Highlands fortress clash rooted in centuries of Scottish pride.' },
  { clubs: ['Alnwick Castle', 'Bamburgh United'], label: 'Northumberland Fortress Derby', intensity: 86, reason: 'Bitter coastal borderland battle separated by 18 miles.' },
  { clubs: ['Conwy Castle', 'Caernarfon Borough'], label: 'Menai Strait Derby', intensity: 85, reason: 'Fierce North Wales walled-town derby.' },
  { clubs: ['Conwy Castle', 'Harlech Castle'], label: 'Gwynedd Crown Derby', intensity: 80, reason: 'Regional Welsh pride on the Irish Sea coast.' },
  { clubs: ['Clarence House', 'Kensington Gate'], label: 'West End Crown Derby', intensity: 87, reason: 'Cross-tier London palace vs. royal quarter showdown.' },
  { clubs: ['Windsor Mews', 'Hampton Court'], label: 'Thames Royal Derby', intensity: 82, reason: 'Thames Valley heritage derby.' },
  { clubs: ['Dunfermline Abbey', 'Culzean Bay'], label: 'Firth & Coast Derby', intensity: 76, reason: 'Scottish Division 2 coastal rivalry.' },

  // EPL & EPL2 (English Pyramids)
  { clubs: ['Yorkshire Dales', 'Lancashire Mills'], label: 'War of the Roses Derby', intensity: 97, reason: 'Fierce cross-Pennines rivalry for Northern English dominance.' },
  { clubs: ['Durham Colliery', 'Yorkshire Dales'], label: 'Northern Pit & Pennine Clash', intensity: 82, reason: 'Traditional Northern powerhouse clash.' },
  { clubs: ['Devon Moors', 'Cornwall Clayworks'], label: 'Tamar Bridge Westcountry Derby', intensity: 86, reason: 'Westcountry neighbors divided by the River Tamar.' },
  { clubs: ['Norfolk Broads', 'Suffolk Wool'], label: 'Old East Anglian Derby', intensity: 89, reason: 'One of England’s fiercest regional bragging-rights derbies.' },
  { clubs: ['Sussex Downs', 'Surrey Heaths'], label: 'South Downs Derby', intensity: 79, reason: 'Home Counties southern corridor rivalry.' },
  { clubs: ['Hampshire Forest', 'Dorset Jurassic'], label: 'New Forest Coast Derby', intensity: 77, reason: 'South-coast territorial derby.' },
  { clubs: ['Berkshire Thames', 'Oxfordshire Vale'], label: 'Upper Thames Derby', intensity: 80, reason: 'Historic cross-tier river valley clash.' },
  { clubs: ['Cambridgeshire Fens', 'Lincolnshire Wolds'], label: 'Fens & Wolds Derby', intensity: 81, reason: 'Eastern Division 2 promotion & territorial grudge match.' },
  { clubs: ['Cumbria Lakes', 'Northumberland Coast'], label: 'Hadrian’s Wall Derby', intensity: 80, reason: 'Far-north borderland duel.' },
  { clubs: ['Derbyshire Peak', 'Staffordshire Potteries'], label: 'Midlands Pottery & Peak Derby', intensity: 78, reason: 'Heartland industrial rivalry.' },

  // EFL & EFL2 (Global / Expensive Pyramids)
  { clubs: ['Dubai Marina', 'Abu Dhabi Palace'], label: 'Emirates Super Clasico', intensity: 95, reason: 'Towering Gulf rivals vying for billionaire-league prestige.' },
  { clubs: ['Doha Corniche', 'Riyadh Kingdom'], label: 'Gulf Capital Derby', intensity: 89, reason: 'High-stakes regional powerhouse duel.' },
  { clubs: ['Geneva Trust', 'Zurich Private'], label: 'Swiss Banking Clasico', intensity: 86, reason: 'Precision vs. flair between Switzerland’s financial capitals.' },
  { clubs: ['Monaco Royale', 'Monaco Fontvieille'], label: 'Principality Harbour Derby', intensity: 93, reason: 'Cross-harbour Monaco civil war whenever both share a division.' },
  { clubs: ['Singapore Bay', 'Macau Palace'], label: 'Pacific Harbour Clasico', intensity: 84, reason: 'East Asian mega-club commercial & sporting clash.' },
  { clubs: ['Athens Acropolis', 'Istanbul Bosphorus'], label: 'Aegean & Bosphorus Derby', intensity: 91, reason: 'Electric Mediterranean atmosphere steeped in cross-sea intensity.' },
  { clubs: ['Amsterdam Canal', 'Antwerp Diamond'], label: 'Low Countries Scheldt Derby', intensity: 83, reason: 'Classic Dutch-Flemish tactical showdown.' },
  { clubs: ['Oslo Fjord', 'Stockholm Archipelago'], label: 'Nordic Crown Derby', intensity: 81, reason: 'Scandinavian capital rivalry.' },

  // GNL & GNL2 (German Pyramids)
  { clubs: ['Berlin Brandenburg', 'Munich Hofbräu'], label: 'Der Klassiker Nord-Süd', intensity: 94, reason: 'German football’s defining capital-vs-Bavaria title rivalry.' },
  { clubs: ['Munich Hofbräu', 'Augsburg Fugger'], label: 'Bavarian Derby', intensity: 86, reason: 'Fiery southern Bavarian neighbors.' },
  { clubs: ['Hamburg Speicherstadt', 'Bremen Schnoor'], label: 'Nordderby', intensity: 92, reason: 'Historic Hanseatic North-German clash.' },
  { clubs: ['Cologne Dom', 'Düsseldorf Altstadt'], label: 'Rheinderby', intensity: 93, reason: 'Unforgiving Rhine carnival-city rivalry.' },
  { clubs: ['Dortmund Westfalen', 'Essen Zollverein'], label: 'Ruhrpott Revierderby', intensity: 96, reason: 'Coal-belt cauldrons colliding in German football’s loudest derby.' },
  { clubs: ['Dortmund Westfalen', 'Bochum Ruhr'], label: 'Westfalen-Ruhr Derby', intensity: 88, reason: 'Short-hop industrial Ruhr corridor duel.' },
  { clubs: ['Duisburg Hafen', 'Essen Zollverein'], label: 'Lower Ruhr Derby', intensity: 83, reason: 'Hard-nosed steel & harbour rivalry.' },
  { clubs: ['Leipzig Gewandhaus', 'Dresden Elbe'], label: 'Saxon Clasico', intensity: 85, reason: 'East German pride between Saxony’s two giants.' },
  { clubs: ['Mainz Gutenberg', 'Frankfurt Skyline'], label: 'Rhein-Main Derby', intensity: 82, reason: 'Cross-river Rhine-Main clash.' },

  // FNL & FNL2 (French Pyramids)
  { clubs: ['Paris Louvre', 'Marseille Vieux Port'], label: 'Le Classique', intensity: 98, reason: 'France’s iconic North-vs-South cultural and sporting war.' },
  { clubs: ['Lyon Fourvière', 'Saint-Étienne Verts'], label: 'Derby Rhône-Alpes', intensity: 96, reason: 'France’s most bitter neighbourhood derby whenever both meet.' },
  { clubs: ['Nice Promenade', 'Cannes Croisette'], label: 'Côte d’Azur Derby', intensity: 84, reason: 'French Riviera bragging-rights battle.' },
  { clubs: ['Nantes Estuaire', 'Rennes Thabor'], label: 'Derby de Bretagne', intensity: 85, reason: 'Historic Breton-Loire territorial pride.' },
  { clubs: ['Montpellier Comédie', 'Marseille Vieux Port'], label: 'Mediterranean Clash', intensity: 80, reason: 'Tempestuous southern coast fixture.' },
  { clubs: ['Metz Moselle', 'Nancy Stanislas'], label: 'Derby Lorrain', intensity: 89, reason: 'Historic Lorraine rivalry in French Division 2.' },
  { clubs: ['Lille Vieux Lille', 'Lens Bollaert'], label: 'Derby du Nord', intensity: 94, reason: 'Flanders vs. mining-basin Northern French classic.' },

  // SFD & SFD2 (Spanish Pyramids)
  { clubs: ['Madrid Sol', 'Barcelona Gràcia'], label: 'El Clásico Español', intensity: 98, reason: 'Spanish football’s defining superpower confrontation.' },
  { clubs: ['Madrid Sol', 'Madrid Salamanca'], label: 'Derbi Madrileño', intensity: 95, reason: 'Fierce cross-city Madrid showdown whenever Salamanca rises.' },
  { clubs: ['Bilbao Casco', 'San Sebastián Parte Vieja'], label: 'Euskal Derbia (Basque)', intensity: 93, reason: 'Passionate Basque country derby uniting craft and grit.' },
  { clubs: ['Sevilla Triana', 'Málaga Costa'], label: 'Andalusian Clasico', intensity: 84, reason: 'Southern Spanish flair and heated Andalusian pride.' },
  { clubs: ['Sevilla Triana', 'Córdoba Patios'], label: 'Guadalquivir Derby', intensity: 81, reason: 'Historic Andalusian river rivalry.' },
  { clubs: ['A Coruña Torre', 'Vigo Ría'], label: 'O Noso Derbi (Galician)', intensity: 91, reason: 'Atlantic Galicia’s loudest coastal feud.' },
  { clubs: ['Tenerife Teide', 'Las Palmas Canteras'], label: 'Derbi Canario', intensity: 90, reason: 'Inter-island Canary Islands classic.' },
  { clubs: ['Valencia Fallas', 'Alicante Explanada'], label: 'Comunitat Valenciana Derby', intensity: 82, reason: 'Levante Mediterranean regional clash.' },
];

const HISTORIC_DERBY_MAP: Map<string, HistoricDerbyDef> = (() => {
  const map = new Map<string, HistoricDerbyDef>();
  for (const d of HISTORIC_DERBIES) {
    const [a, b] = d.clubs;
    map.set(`${a}::${b}`, d);
    map.set(`${b}::${a}`, d);
  }
  return map;
})();

export function findHistoricDerby(clubA: string, clubB: string): HistoricDerbyDef | null {
  if (!clubA || !clubB || clubA === clubB) return null;
  return HISTORIC_DERBY_MAP.get(`${clubA}::${bKey(clubB)}`) ?? null;
}

function bKey(clubB: string): string {
  return clubB;
}

export const DOMESTIC_CUP_CONFIGS: Record<string, DomesticCupConfig> = {
  EPL: {
    id: 'cup_epl',
    name: 'The Sovereign FA Challenge Cup',
    shortName: 'Sovereign FA Cup',
    country: 'England',
    tier1Code: 'EPL',
    tier2Code: 'EPL2',
    color: '#F59E0B',
    ruleVariant: 'OPEN_DRAW_ET_PENS',
    rulesHeadline: 'All-32 Open Draw · Single-Leg ET + Pens',
    ruleSummary:
      'All 32 clubs from EPL & EPL2 enter together in the Round of 32 with an unseeded open draw. Single-leg knockouts throughout with 30-minute Extra Time and Penalties if level.',
    hasPreliminaryRound: false,
    twoLeggedSemis: false,
    straightToPensEarly: false,
    lowerTierHomeAdvantage: false,
    seedTopTeams: false,
    winnerPrizeM: 4.5,
    runnerUpPrizeM: 2.2,
  },
  SFD: {
    id: 'cup_sfd',
    name: 'Copa de la Corona',
    shortName: 'Copa Corona',
    country: 'Spain',
    tier1Code: 'SFD',
    tier2Code: 'SFD2',
    color: '#EF4444',
    ruleVariant: 'PRELIM_TWO_LEG_SEMIS',
    rulesHeadline: 'T2 Preliminary · Staggered T1 Entry · 2-Leg Semis',
    ruleSummary:
      'All 16 SFD2 clubs contest a Preliminary Round first. The 8 survivors meet lower-ranked SFD sides in the Round of 24 before the top 8 SFD seeds enter at Round of 16. Semi-Finals are played over two legs (Home & Away).',
    hasPreliminaryRound: true,
    twoLeggedSemis: true,
    straightToPensEarly: false,
    lowerTierHomeAdvantage: true,
    seedTopTeams: false,
    winnerPrizeM: 4.2,
    runnerUpPrizeM: 2.0,
  },
  GNL: {
    id: 'cup_gnl',
    name: 'DFB-Meisterpokal',
    shortName: 'Meisterpokal',
    country: 'Germany',
    tier1Code: 'GNL',
    tier2Code: 'GNL2',
    color: '#EAB308',
    ruleVariant: 'UNDERDOG_HOME_STRAIGHT_PENS_EARLY',
    rulesHeadline: 'All-32 Entry · T2 Hosts T1 · Early Straight Pens',
    ruleSummary:
      'All 32 clubs from GNL & GNL2 enter in Round of 32. Tier 2 clubs always receive home advantage when drawn against Tier 1 opponents, and drawn R32/R16 ties go straight to penalties after 90 minutes (ET returns from QF onward).',
    hasPreliminaryRound: false,
    twoLeggedSemis: false,
    straightToPensEarly: true,
    lowerTierHomeAdvantage: true,
    seedTopTeams: false,
    winnerPrizeM: 4.0,
    runnerUpPrizeM: 1.9,
  },
  RPL: {
    id: 'cup_rpl',
    name: "Coppa d'Italia Reale",
    shortName: 'Coppa Reale',
    country: 'Italy',
    tier1Code: 'RPL',
    tier2Code: 'RPL2',
    color: '#38BDF8',
    ruleVariant: 'PRELIM_SEEDED_BRACKET',
    rulesHeadline: 'T2 Preliminary · Seeded R16 Bye · Top Seed Hosts',
    ruleSummary:
      '16 RPL2 clubs battle in a Preliminary Round before joining bottom-half RPL teams in the Round of 24. The Top 8 RPL clubs receive automatic byes into Round of 16 with seeded home advantage.',
    hasPreliminaryRound: true,
    twoLeggedSemis: false,
    straightToPensEarly: false,
    lowerTierHomeAdvantage: false,
    seedTopTeams: true,
    winnerPrizeM: 3.9,
    runnerUpPrizeM: 1.85,
  },
  FNL: {
    id: 'cup_fnl',
    name: 'Coupe de la République',
    shortName: 'Coupe Rép.',
    country: 'France',
    tier1Code: 'FNL',
    tier2Code: 'FNL2',
    color: '#3B82F6',
    ruleVariant: 'OPEN_STRAIGHT_PENS',
    rulesHeadline: 'All-32 Open Draw · Straight to Penalties (No ET pre-Final)',
    ruleSummary:
      'All 32 clubs from FNL & FNL2 enter an unseeded open draw from Round of 32. Level ties in every round prior to the Final skip Extra Time and go directly to a dramatic penalty shootout.',
    hasPreliminaryRound: false,
    twoLeggedSemis: false,
    straightToPensEarly: true,
    lowerTierHomeAdvantage: false,
    seedTopTeams: false,
    winnerPrizeM: 3.7,
    runnerUpPrizeM: 1.75,
  },
  EFL: {
    id: 'cup_efl',
    name: "Custodian's Royal Shield",
    shortName: 'Royal Shield',
    country: 'Saudi Arabia',
    tier1Code: 'EFL',
    tier2Code: 'EFL2',
    color: '#10B981',
    ruleVariant: 'SEEDED_TWO_LEG_SEMIS',
    rulesHeadline: 'All-32 Seeded Bracket · 2-Leg Semi-Finals',
    ruleSummary:
      'All 32 clubs from EFL & EFL2 enter a reputation-seeded Round of 32 bracket (#1 vs #32). Single-leg ties through the Quarter-Finals, followed by Two-Legged Semi-Finals and a neutral Final.',
    hasPreliminaryRound: false,
    twoLeggedSemis: true,
    straightToPensEarly: false,
    lowerTierHomeAdvantage: false,
    seedTopTeams: true,
    winnerPrizeM: 5.4,
    runnerUpPrizeM: 2.6,
  },
};

export function getDomesticCupConfig(
  tier1Code: string,
  tier1Entry?: LeagueEntry | null,
  tier2Code?: string
): DomesticCupConfig {
  if (DOMESTIC_CUP_CONFIGS[tier1Code]) {
    const cfg = DOMESTIC_CUP_CONFIGS[tier1Code];
    return tier2Code && cfg.tier2Code !== tier2Code ? { ...cfg, tier2Code } : cfg;
  }
  const country = LEAGUE_NATION_MAP[tier1Code] || tier1Entry?.name || tier1Code;
  const resolvedT2 = tier2Code ?? getPairedLeague(tier1Code, tier1Entry);
  return {
    id: `cup_${tier1Code.toLowerCase()}`,
    name: `${country} Grand Challenge Trophy`,
    shortName: `${tier1Code} Trophy`,
    country,
    tier1Code,
    tier2Code: resolvedT2,
    color: '#A78BFA',
    ruleVariant: 'OPEN_DRAW_ET_PENS',
    rulesHeadline: 'All-Clubs Open Draw · Single-Leg ET + Pens',
    ruleSummary: `All ${tier1Code}${resolvedT2 ? ` & ${resolvedT2}` : ''} clubs compete in an annual open knockout tournament with Extra Time and Penalties.`,
    hasPreliminaryRound: false,
    twoLeggedSemis: false,
    straightToPensEarly: false,
    lowerTierHomeAdvantage: false,
    seedTopTeams: false,
    winnerPrizeM: 3.5,
    runnerUpPrizeM: 1.6,
  };
}

export interface TraitAttributeRule {
  allowedPositions?: string[];
  excludedPositions?: string[];
  minHeightCm?: number;
  maxHeightCm?: number;
  isGk?: boolean;
  minAttrs?: Record<string, number>;
  loseIfBelow?: Record<string, number>;
  trainingBoosts?: Record<string, number>;
  trainable?: boolean;
  summary: string;
}

export const TRAIT_ATTRIBUTE_RULES: Record<string, TraitAttributeRule> = {
  'Clinical Finisher': {
    allowedPositions: ['ST', 'LW', 'RW', 'CAM'],
    minAttrs: { Finishing: 80, Composure: 74 },
    loseIfBelow: { Finishing: 72, Composure: 68 },
    trainingBoosts: { Finishing: 4, Composure: 2 },
    trainable: true,
    summary: 'Deadly conversion inside the 18-yard box, especially in 1v1 duels against goalkeepers.',
  },
  'Big-Game Clutch': {
    minAttrs: { Composure: 78, Moral: 75 },
    loseIfBelow: { Composure: 70 },
    trainingBoosts: { Composure: 3, Moral: 3 },
    trainable: true,
    summary: 'Elevates rating, composure, and conversion in tournament knockouts, derbies, and finals.',
  },
  'Finesse Shot': {
    allowedPositions: ['LW', 'RW', 'CAM', 'ST', 'LM', 'RM'],
    minAttrs: { Technique: 76, Finishing: 74, Flair: 72 },
    loseIfBelow: { Technique: 70, Finishing: 68 },
    trainingBoosts: { Technique: 3, Finishing: 2, Flair: 2 },
    trainable: true,
    summary: 'Curled efforts into the far upper or lower corners with high dip and swerve.',
  },
  'Long-Range Cannon': {
    excludedPositions: ['CB', 'GK'],
    minAttrs: { Longshots: 78, Technique: 74 },
    loseIfBelow: { Longshots: 71 },
    trainingBoosts: { Longshots: 4, Technique: 2 },
    trainable: true,
    summary: 'Thunderous strikes from 25+ yards out that consistently test the goalkeeper.',
  },
  'Killer Through-Balls': {
    allowedPositions: ['CAM', 'CM', 'CDM', 'LW', 'RW', 'LM', 'RM'],
    minAttrs: { Vision: 78, Passing: 78, Technique: 74 },
    loseIfBelow: { Vision: 71, Passing: 71 },
    trainingBoosts: { Vision: 3, Passing: 3, Technique: 2 },
    trainable: true,
    summary: 'Threaded passes cutting through congested midfields and high defensive backlines.',
  },
  'Dribble Wizard': {
    excludedPositions: ['CB', 'GK'],
    maxHeightCm: 191,
    minAttrs: { Dribbling: 80, Flair: 76, Acceleration: 75 },
    loseIfBelow: { Dribbling: 73, Acceleration: 68 },
    trainingBoosts: { Dribbling: 4, Flair: 2, Acceleration: 1 },
    trainable: true,
    summary: 'Glides past multiple challenges in tight spaces with close ball control and agility.',
  },
  'Set-Piece Specialist': {
    excludedPositions: ['GK'],
    minAttrs: { Technique: 78, Longshots: 74, Crossing: 75 },
    loseIfBelow: { Technique: 72 },
    trainingBoosts: { Technique: 3, Longshots: 2, Crossing: 2 },
    trainable: true,
    summary: 'Dead-ball accuracy generating direct free kick goals and pinpoint set-piece deliveries.',
  },
  'Aerial Titan': {
    minHeightCm: 186,
    minAttrs: { Heading: 78, Jumping_Reach: 78 },
    loseIfBelow: { Jumping_Reach: 70, Heading: 70 },
    trainingBoosts: { Heading: 4, Jumping_Reach: 2 },
    trainable: true,
    summary: 'Commanding aerial presence winning headers in both boxes and dominating high crosses.',
  },
  'Ball-Playing Defender': {
    allowedPositions: ['CB', 'LB', 'RB', 'CDM'],
    minAttrs: { Passing: 74, Composure: 74, Technique: 72, Tackling: 74 },
    loseIfBelow: { Passing: 68, Tackling: 68 },
    trainingBoosts: { Passing: 3, Composure: 3, Technique: 2 },
    trainable: true,
    summary: 'Steps out from deep defence with accurate forward distribution to initiate counters.',
  },
  'Hard Tackler': {
    allowedPositions: ['CB', 'LB', 'RB', 'CDM', 'CM'],
    minAttrs: { Tackling: 78, Aggression: 75, Positioning: 72 },
    loseIfBelow: { Tackling: 71 },
    trainingBoosts: { Tackling: 4, Aggression: 2, Positioning: 2 },
    trainable: true,
    summary: 'Authoritative ball-winning challenges halting transitions and regaining possession.',
  },
  'Engine Room': {
    allowedPositions: ['CM', 'CDM', 'LM', 'RM', 'LB', 'RB'],
    minAttrs: { Stamina: 82, Workrate: 80 },
    loseIfBelow: { Stamina: 73, Workrate: 72 },
    trainingBoosts: { Stamina: 4, Workrate: 3 },
    trainable: true,
    summary: 'Endless box-to-box work ethic sustaining high-tempo pressing and transitions for 90 minutes.',
  },
  'Speed Merchant': {
    excludedPositions: ['GK'],
    minAttrs: { Pace: 84, Acceleration: 82 },
    loseIfBelow: { Pace: 77, Acceleration: 75 },
    trainingBoosts: { Pace: 3, Acceleration: 3 },
    trainable: true,
    summary: 'Rapid burst of acceleration stretching defensive structures on counter-attacks.',
  },
  'Pressing Monster': {
    excludedPositions: ['GK'],
    minAttrs: { Workrate: 80, Aggression: 76, Stamina: 76 },
    loseIfBelow: { Workrate: 72, Stamina: 70 },
    trainingBoosts: { Workrate: 3, Aggression: 2, Stamina: 2 },
    trainable: true,
    summary: 'Relentless harassment of ball-carriers forcing high turnovers in the opponent half.',
  },
  'Injury Prone': {
    trainable: false,
    summary: 'Susceptible to heavy challenges and muscular strain; experiences longer recovery layoffs.',
  },
  'Captain Material': {
    minAttrs: { Composure: 78, Workrate: 75 },
    loseIfBelow: { Composure: 70 },
    trainingBoosts: { Composure: 3, Workrate: 2 },
    trainable: true,
    summary: 'Natural on-pitch leader inspiring squad morale and maintaining team composure under fire.',
  },

  // Goalkeeper Traits
  'Sweeper Keeper': {
    isGk: true,
    allowedPositions: ['GK'],
    minAttrs: { Rushing_Out_Tendency: 76, Acceleration: 68, Technique: 65 },
    loseIfBelow: { Rushing_Out_Tendency: 68 },
    trainingBoosts: { Rushing_Out_Tendency: 4, Acceleration: 2 },
    trainable: true,
    summary: 'Proactively charges off the line to sweep up through-balls and relieve defensive pressure.',
  },
  'Penalty Saver': {
    isGk: true,
    allowedPositions: ['GK'],
    minAttrs: { Reflexes: 78, Composure: 76 },
    loseIfBelow: { Reflexes: 70 },
    trainingBoosts: { Reflexes: 3, Composure: 3 },
    trainable: true,
    summary: 'Anticipates penalty taker run-ups with uncanny accuracy during regular time and shootouts.',
  },
  'One-on-One Wall': {
    isGk: true,
    allowedPositions: ['GK'],
    minAttrs: { Goalkeeping: 78, Composure: 76, Reflexes: 76 },
    loseIfBelow: { Goalkeeping: 71, Reflexes: 70 },
    trainingBoosts: { Goalkeeping: 3, Reflexes: 2, Composure: 2 },
    trainable: true,
    summary: 'Stays big and cuts down shooting angles when facing breakaways and point-blank shots.',
  },
  'Commanding Presence': {
    isGk: true,
    allowedPositions: ['GK'],
    minHeightCm: 188,
    minAttrs: { Jumping_Reach: 76, Punching_Tendency: 74, Composure: 74 },
    loseIfBelow: { Jumping_Reach: 69 },
    trainingBoosts: { Punching_Tendency: 3, Jumping_Reach: 2, Composure: 2 },
    trainable: true,
    summary: 'Dominates the 6-yard box by claiming crosses and punching clear under heavy physical pressure.',
  },
  'Reflex Cat': {
    isGk: true,
    allowedPositions: ['GK'],
    minAttrs: { Reflexes: 82, Acceleration: 70 },
    loseIfBelow: { Reflexes: 74 },
    trainingBoosts: { Reflexes: 4, Acceleration: 1 },
    trainable: true,
    summary: 'Ultra-fast instinctive reaction saves against deflections, headers, and quick-fire tap-ins.',
  },
  'Long Thrower': {
    isGk: true,
    allowedPositions: ['GK'],
    minAttrs: { Goalkeeping: 74, Vision: 68 },
    loseIfBelow: { Goalkeeping: 68 },
    trainingBoosts: { Goalkeeping: 2, Vision: 3 },
    trainable: true,
    summary: 'Launches rapid counter-attacks with powerful, accurate overarm throws into midfield.',
  },
};

export const GOAL_TYPES: GoalType[] = [
  'Open Play',
  'Counter',
  'Header',
  'Long Shot',
  'Curler',
  'Near-Post Blast',
  'Volley',
  'Chip',
  'Tap-In',
  'Free Kick',
  'Solo Run',
  'Acrobatic',
  'Bicycle Kick',
  'Direct Corner',
  'Penalty',
];



