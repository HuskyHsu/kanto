import type { EspDevice } from '../esp';

export type TradeEvent =
  | { event: 'phase'; message: string; tone?: string }
  | { event: 'log'; message: string }
  | { event: 'device'; model?: string; firmware?: string }
  | { event: 'room'; traded: number }
  | { event: 'menu' }
  | { event: 'offer'; slot: number; taken: boolean }
  | { event: 'trading' }
  | { event: 'declining'; value: boolean }
  | { event: 'opponent_party'; name: string; game?: number; party: (Uint8Array | null)[] }
  | { event: 'received'; slot: number; pk3: Uint8Array };

export declare class CancelledError extends Error {}

export declare class TradeSession {
  constructor(options: {
    device: EspDevice;
    party: (Uint8Array | null)[];
    selected?: number;
    emit: (event: TradeEvent) => void;
  });

  declineTrade(): void;
  offerSlot(slot: number): void;
  run(signal?: AbortSignal): Promise<void>;
}
