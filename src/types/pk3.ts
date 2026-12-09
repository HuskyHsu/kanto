export interface Pk3Evs {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}

export interface Pk3Ivs {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}

export interface Pk3MoveSlot {
  moveId: number;
  pp: number;
  ppUps: number; // 0..3
}

export interface Pk3ReadOnlyInfo {
  pid: number;
  otid: number;
  tid: number;
  sid: number;
  nickname: string;
  otName: string;
  language: number;
  flags: number;
  isBadEgg: boolean;
  hasSpecies: boolean;
  isEgg: boolean;
  isShiny: boolean;
  gender: 0 | 1 | 2; // 0=male, 1=female, 2=none
  natureIndex: number; // 0..24 (PID % 25)
  internalSpeciesId: number;
  nationalId: number;
  exp: number;
  level: number;
  friendship: number;
  ivs: Pk3Ivs;
  abilityBit: number; // 0 or 1
  metLocation: number;
  metLevel: number;
  ballId: number;
  gameOfOrigin: number;
  otGender: number;
  checksum: number;
  computedChecksum: number;
  isEncrypted: boolean;
  originalByteLength: number;
}

export interface Pk3EditableData {
  evs: Pk3Evs;
  moves: [Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot];
  heldItemId: number;
}

export interface Pk3Document {
  readOnly: Pk3ReadOnlyInfo;
  editable: Pk3EditableData;
  /** Original 80-byte PC box representation */
  raw80: Uint8Array;
  /** Original decrypted 48-byte substructures (0x20..0x4F) in physical G/A/E/M order */
  decrypted48: Uint8Array;
}

export interface Pk3ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}
