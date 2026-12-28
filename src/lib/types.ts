/** Who can see a document: everyone at the table, or only the DM. */
export type Visibility = 'party' | 'dm'

export interface Doc {
  id: string
  visibility: Visibility
  /** User id of whoever created it. Creators and the DM can edit. */
  by: string
  updated: number
}

/** Which part of a portrait shows in its round frame. */
export interface Crop {
  /** 0 shows the left or top edge, 1 the right or bottom edge. */
  x: number
  y: number
  /** 1 just fills the frame. */
  zoom: number
}

export interface User extends Doc {
  name: string
  role: 'dm' | 'player'
}

export interface Campaign extends Doc {
  name: string
  tagline: string
  /** Local date and time, as a datetime-local input gives it. */
  nextSession: string
  /** Battle map currently on the table. */
  activeBattle: string
}

export type Attitude = 'unknown' | 'friendly' | 'neutral' | 'hostile'
export type Fate = 'alive' | 'missing' | 'dead'

/**
 * A written page. NPCs, monsters and items are pages too, so links, search, sharing and the
 * published database rules treat them like any other note.
 */
export interface Note extends Doc {
  kind: 'session' | 'lore' | 'npc' | 'monster' | 'item'
  title: string
  /** Session number; 0 for other pages. */
  number: number
  date: string
  body: string
  /** Id of the main note this one sits under. */
  parent?: string
  /** Only items have this. A monster's numbers are in its secret. */
  item?: ItemFacts
  // Only NPCs have these, apart from the portrait.
  role?: string
  species?: string
  place?: string
  attitude?: Attitude
  fate?: Fate
  portrait?: string
  crop?: Crop
}

/**
 * DM-only information about another document, keyed by that document's id.
 * It is a separate document so that a server can withhold the whole row
 * from players, rather than trusting the page to hide part of one.
 */
export interface Secret extends Doc {
  body?: string
  hp?: number
  maxHp?: number
  /** Stat block of a monster. */
  stats?: MonsterStats
  /** For a token: id of the monster it was made from. */
  monster?: string
}

export interface MonsterAction {
  id: string
  group: 'trait' | 'action' | 'bonus' | 'reaction' | 'legendary'
  name: string
  /** Attack bonus; 0 when there is no attack roll. */
  hit: number
  damage: string
  text: string
}
export interface MonsterStats {
  size: 'Tiny' | 'Small' | 'Medium' | 'Large' | 'Huge' | 'Gargantuan'
  /** For creatures that can be one of two sizes. */
  orSize?: string
  type: string
  alignment: string
  ac: number
  /** Initiative bonus, when it isn't just the Dexterity modifier. */
  init?: number
  hp: number
  hpDice: string
  speed: string
  /** Challenge rating, such as "1/4" or "5". */
  cr: string
  abilities: Record<Ability, number>
  /** Abilities it is proficient in saving with. */
  saves: Ability[]
  skills: string
  defenses: string
  senses: string
  languages: string
  gear?: string
  actions: MonsterAction[]
}

export interface ItemFacts {
  type: string
  /** '' for things that aren't magical. */
  rarity: string
  attunement: boolean
  weight: string
  value: string
  /** Dice rolled when it is used, such as "2d4+2 healing". */
  roll: string
  /** Using it lowers the number carried. */
  usedUp: boolean
  // Weapons only.
  ability: 'str' | 'dex' | 'finesse'
  bonus: number
  damage: string
}

export interface WorldMap extends Doc {
  name: string
  body?: string
  image: string
  width: number
  height: number
}

export type MarkerIcon = 'town' | 'castle' | 'ruin' | 'cave' | 'port' | 'camp' | 'danger' | 'quest' | 'note'

export interface Marker extends Doc {
  mapId: string
  /** Position as a fraction of the map's width and height. */
  x: number
  y: number
  icon: MarkerIcon
  title: string
  body: string
  /** Id of a note, or the address of any other page, such as "battle-abc123". */
  linkNote: string
  linkMap: string
}

export interface Battle extends Doc {
  name: string
  body?: string
  image: string
  width: number
  height: number
  /** Number of grid squares across the image. */
  cols: number
  offsetX: number
  offsetY: number
  showGrid: boolean
  feet: number
  fog: boolean
  /** Revealed squares, as "column,row". */
  revealed: string[]
  round: number
  turn: string
}

export interface Token extends Doc {
  battleId: string
  name: string
  color: string
  /** Position in grid squares. */
  col: number
  row: number
  /** Width in grid squares. */
  size: number
  characterId: string
  image: string
  crop?: Crop
  initiative: number | null
  conditions: string[]
}

export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'
/** 0 none, 0.5 half, 1 proficient, 2 expertise. */
export type Prof = 0 | 0.5 | 1 | 2

export interface Attack {
  id: string
  name: string
  bonus: number
  damage: string
  notes: string
}
export interface Spell {
  id: string
  name: string
  level: number
  prepared: boolean
  notes: string
}
export interface Item {
  id: string
  name: string
  qty: number
  weight: string
  /** Id of the page in Items it was added from. */
  from?: string
  roll?: string
  usedUp?: boolean
}
export interface Feature {
  id: string
  name: string
  text: string
}

export interface Character extends Doc {
  /** Player who controls this character. */
  ownerId: string
  name: string
  species: string
  className: string
  level: number
  background: string
  alignment: string
  portrait: string
  crop?: Crop
  color: string
  abilities: Record<Ability, number>
  saves: Record<Ability, boolean>
  skills: Record<string, Prof>
  /** Extra bonuses from items or features, keyed by skill or ability name. */
  misc: Record<string, number>
  /** 0 means "work it out from the level". */
  profOverride: number
  ac: number
  speed: string
  initMisc: number
  hp: number
  maxHp: number
  tempHp: number
  hitDice: string
  hitDiceUsed: number
  deathSuccess: number
  deathFail: number
  inspiration: boolean
  spellAbility: Ability | ''
  /** Slots per spell level, index 0 is level 1. */
  slots: { max: number; used: number }[]
  attacks: Attack[]
  spells: Spell[]
  items: Item[]
  coins: { cp: number; sp: number; ep: number; gp: number; pp: number }
  features: Feature[]
  proficiencies: string
  story: string
}

export interface Die {
  sides: number
  value: number
  dropped: boolean
}

export interface Roll extends Doc {
  who: string
  label: string
  expr: string
  dice: Die[]
  total: number
  /** Natural 20 or natural 1 on the d20 that counted. */
  natural: 'crit' | 'fumble' | ''
}

export interface Collections {
  campaign: Campaign
  users: User
  notes: Note
  secrets: Secret
  maps: WorldMap
  markers: Marker
  battles: Battle
  tokens: Token
  characters: Character
  rolls: Roll
}
export type CollectionName = keyof Collections
