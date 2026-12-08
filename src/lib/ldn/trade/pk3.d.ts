export declare class Pk3 {
  readonly species: number;
  readonly speciesName: string;
  readonly nickname: string;
  readonly level: number;
  readonly isEgg: boolean;
  readonly isShiny: boolean;
  readonly gender: number;
  readonly heldItem: number;
  export(): Uint8Array;
}

export declare function parse(bytes: Uint8Array): Pk3;
