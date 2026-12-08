export interface EspDeviceInfo {
  chip: string;
  version: string;
  build?: string;
}

export interface KeyStatusFlags {
  kek?: boolean;
  gen?: boolean;
  master00?: boolean;
  master12?: boolean;
  protocol1?: boolean;
  protocol3?: boolean;
  complete?: boolean;
}

export declare class EspDevice extends EventTarget {
  port: unknown;
  info: EspDeviceInfo | null;
  attached: boolean;
  attaching: boolean;
  onAdapterFrame: ((payload: Uint8Array) => void) | null;
  heardAt: number;
  readAt: number;
  baudRate: number;

  static available(): boolean;
  static requestPort(): Promise<unknown>;

  open(port: unknown): Promise<void>;
  close(): Promise<void>;
  command(text: string, timeoutMs?: number): Promise<string[]>;
  keyStatus(): Promise<KeyStatusFlags>;
  setKeys(keys: Record<string, string>): Promise<KeyStatusFlags>;
  sendAdapter(payload: Uint8Array): Promise<void>;
}
