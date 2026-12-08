export interface FirmwarePart {
  address: number;
  path: string;
}

export interface FirmwareManifest {
  base: string;
  bridge: {
    version: string;
    chips: Record<string, { tested: boolean; parts: FirmwarePart[] }>;
  };
}

export declare function loadManifest(url?: string): Promise<FirmwareManifest>;
