export interface ParsedProdKeys {
  keys: Record<string, string>;
  missing: string[];
  malformed: string[];
}

export declare const REQUIRED_KEYS: readonly string[];
export declare function parseProdKeys(text: string): ParsedProdKeys;
