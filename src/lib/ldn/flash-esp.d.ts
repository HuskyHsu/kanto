import type { FirmwareManifest } from './manifest';

export interface FlashBridgeOptions {
  onStatus?: (message: string) => void;
  onProgress?: (fraction: number) => void;
  onLog?: (text: string) => void;
  eraseAll?: boolean;
}

export declare function flashBridge(
  port: unknown,
  manifest: FirmwareManifest,
  options?: FlashBridgeOptions,
): Promise<{ chip: string; version: string }>;
