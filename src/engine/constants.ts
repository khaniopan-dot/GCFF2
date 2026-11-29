export const SIM_VERSION = '2.0';
export const MATCH_MINUTES = 90;
export const EXTRA_TIME_MINUTES = 120;
export const MAX_SUBSTITUTIONS = 5;

export const HOME_SHOT_BOOST = 1.1;
export const HOME_XG_BOOST = 1.05;
export const HOME_POSSESSION = 1.5;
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

export const LEAGUE_HOME_NAT: Record<string, string> = {
  RPL: 'ENG',
  EPL: 'ENG',
  GNL: 'GER',
  FNL: 'FRA',
  SFD: 'ESP',
};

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

export const MAX_SQUAD_BUY = 25;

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
};

export const POSITION_COMPAT: Record<string, string[]> = {
  GK: ['GK'],
  CB: ['CB', 'CDM'],
  LB: ['LB', 'LW', 'CM'],
  RB: ['RB', 'RW', 'CM'],
  LM: ['LW', 'LB', 'CM'],
  RM: ['RW', 'RB', 'CM'],
  CDM: ['CDM', 'CM', 'CB'],
  CM: ['CM', 'CDM', 'CAM'],
  CAM: ['CAM', 'CM', 'LW', 'RW'],
  LW: ['LW', 'RW', 'CAM'],
  RW: ['RW', 'LW', 'CAM'],
  ST: ['ST', 'LW', 'RW', 'CAM'],
};

export const STYLE_FORMS: Record<string, { in: string; out: string }> = {
  'Tiki-Taka': { in: '4-1-2-3', out: '4-4-1-1' },
  'Total Football': { in: '3-4-3', out: '4-3-3' },
  Possession: { in: '4-3-3', out: '4-1-4-1' },
  'Wing Play': { in: '4-3-3', out: '4-5-1' },
  'Long Ball': { in: '4-4-2', out: '4-5-1' },
  'Direct Football': { in: '4-2-2-2', out: '4-4-2' },
  Balanced: { in: '4-2-3-1', out: '4-4-2' },
  'Counter-Attack': { in: '4-3-3', out: '5-4-1' },
  'High Press': { in: '4-2-3-1', out: '4-4-2' },
  Gegenpress: { in: '4-3-3', out: '4-4-2' },
  'Park the Bus': { in: '4-5-1', out: '5-4-1' },
  Catenaccio: { in: '4-4-2', out: '5-3-2' },
  'Route One': { in: '4-4-2', out: '4-4-1-1' },
  'Vertical Tiki-Taka': { in: '4-2-1-3', out: '4-4-2' },
  'Samba Football': { in: '4-2-2-2', out: '4-4-2' },
};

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
};

export const STYLE_MODS: Record<string, { att: number; mid: number; def: number }> = Object.fromEntries(
  Object.entries(RAW_STYLE_MODS).map(([k, v]) => [k, normaliseStyleMod(v)])
);

export function registerCustomFormation(name: string, slots: string[]): void {
  FORMATIONS[name] = slots;
}

export function registerCustomTacticalStyle(
  name: string,
  mod: { att?: number; mid?: number; def?: number },
  forms?: { in: string; out: string }
): void {
  STYLE_MODS[name] = normaliseStyleMod(mod);
  if (forms) STYLE_FORMS[name] = forms;
}

export const GEN_STYLE_MODS: Record<string, Record<string, number>> = {
  'Tiki-Taka': { Passing: 5, Technique: 5, Vision: 4, Tempo: 3, Dribbling: 2, Pace: -3 },
  'Counter-Attack': { Pace: 5, Acceleration: 5, Finishing: 3, Composure: 2, Passing: -2, Vision: -3 },
  'High Press': { Stamina: 5, Aggression: 5, Tackling: 2, Pace: 2, Composure: -2 },
  Possession: { Passing: 4, Vision: 3, Technique: 3, Dribbling: 2, Tempo: 2 },
  'Direct Football': { Longshots: 4, Heading: 3, Finishing: 3, Passing: -3, Technique: -3, Flair: -2 },
  Gegenpress: { Stamina: 4, Aggression: 4, Tackling: 3, Pace: 2, Technique: -1 },
  'Wing Play': { Crossing: 5, Pace: 3, Dribbling: 3, Heading: -2 },
  'Total Football': { Passing: 2, Vision: 2, Technique: 2, Dribbling: 2, Pace: 2, Stamina: 2 },
  'Park the Bus': { Tackling: 5, Composure: 3, Aggression: 2, Pace: -3, Finishing: -3, Flair: -3 },
  'Long Ball': { Heading: 5, Jumping_Reach: 3, Longshots: 2, Passing: -3, Technique: -2 },
  Balanced: {},
  Catenaccio: { Tackling: 4, Composure: 3, Heading: 2, Pace: -2, Flair: -2 },
  'Route One': { Heading: 4, Jumping_Reach: 4, Finishing: 3, Technique: -3, Vision: -2 },
  'Vertical Tiki-Taka': { Passing: 4, Vision: 3, Finishing: 3, Pace: 2 },
  'Samba Football': { Dribbling: 5, Flair: 5, Technique: 4, Finishing: 2, Tackling: -3 },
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
export const GK_ATTRS = new Set(['Goalkeeping', 'Punching_Tendency', 'Rushing_Out_Tendency']);
export const GEN_GK_ATTRS = new Set([
  'Goalkeeping',
  'Punching_Tendency',
  'Rushing_Out_Tendency',
  'Jumping_Reach',
  'Composure',
  'Aggression',
  'Stamina',
]);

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
];

export const MANAGER_LAST = [
  'Wenger', 'Klopp', 'Guardiola', 'Ancelotti', 'Mourinho', 'Simeone', 'Deschamps', 'Bielsa',
  'Pochettino', 'Tuchel', 'Emery', 'Benitez', 'Rangnick', 'Enrique', 'Martinez', 'Capello', 'Santo', 'Zidane',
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
  GROUP: 0.0,
};

export const CHAMPIONS_CUP_PRESTIGE: Record<string, number> = {
  WINNER: 8.0,
  'RUNNER-UP': 5.0,
  SEMIFINAL: 3.2,
  GROUP_WINNER: 1.6,
  GROUP: 0.4,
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
];

export const ATTRIBUTE_GROUPS: Array<{ title: string; keys: Array<{ key: string; label: string }> }> = [
  {
    title: 'Attacking & Finishing',
    keys: [
      { key: 'Finishing', label: 'Finishing' },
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
    title: 'Defending & Physical',
    keys: [
      { key: 'Tackling', label: 'Tackling' },
      { key: 'Aggression', label: 'Aggression' },
      { key: 'Pace', label: 'Pace' },
      { key: 'Acceleration', label: 'Acceleration' },
      { key: 'Stamina', label: 'Stamina' },
      { key: 'Jumping_Reach', label: 'Jumping Reach' },
    ],
  },
  {
    title: 'Goalkeeping',
    keys: [
      { key: 'Goalkeeping', label: 'Goalkeeping' },
      { key: 'Punching_Tendency', label: 'Punching' },
      { key: 'Rushing_Out_Tendency', label: 'Rushing Out' },
    ],
  },
];
