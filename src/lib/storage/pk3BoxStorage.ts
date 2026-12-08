import { buildPresetPk3 } from '../pk3/presets.ts';

export interface StoredBoxEntry {
  id: string;
  hex: string;
  addedAt: number;
  source: 'preset' | 'upload' | 'switch';
}

export interface Pk3WorkspaceStorage {
  version: 1;
  party: (string | null)[]; // 6 slots of 80-byte hex strings
  box: StoredBoxEntry[];
  autoDownloadReceived: boolean;
  updatedAt: number;
}

const STORAGE_KEY = 'kanto_pk3_workspace_v1';

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function createDefaultStorage(): Pk3WorkspaceStorage {
  // Default 2 Pokémon required for Switch Trade Center: Charmander Lv.5 + Ditto Lv.10
  const charmanderHex = bytesToHex(buildPresetPk3('charmander'));
  const dittoHex = bytesToHex(buildPresetPk3('ditto'));
  return {
    version: 1,
    party: [charmanderHex, dittoHex, null, null, null, null],
    box: [],
    autoDownloadReceived: true,
    updatedAt: Date.now(),
  };
}

export function loadWorkspaceStorage(): Pk3WorkspaceStorage {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultStorage();
    const parsed = JSON.parse(raw) as Partial<Pk3WorkspaceStorage>;
    if (!Array.isArray(parsed.party) || parsed.party.length !== 6) {
      return createDefaultStorage();
    }
    return {
      version: 1,
      party: parsed.party,
      box: Array.isArray(parsed.box) ? parsed.box : [],
      autoDownloadReceived:
        typeof parsed.autoDownloadReceived === 'boolean' ? parsed.autoDownloadReceived : true,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return createDefaultStorage();
  }
}

export function saveWorkspaceStorage(data: Pk3WorkspaceStorage): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, updatedAt: Date.now() }));
  } catch {
    // Ignore storage quota errors
  }
}

export function downloadPk3File(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
