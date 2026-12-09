import PageViewToggle from '@/components/PageViewToggle';
import { useMoveContext } from '@/contexts/MoveContext';
import { usePokemonContext } from '@/contexts/PokemonContext';
import type { EspDevice, EspDeviceInfo, KeyStatusFlags } from '@/lib/ldn/esp';
import { validatePk3Edits } from '@/lib/pk3/legality';
import { parsePk3 } from '@/lib/pk3/parser';
import { serializePk3 } from '@/lib/pk3/serializer';
import {
  bytesToHex,
  downloadPk3File,
  hexToBytes,
  loadWorkspaceStorage,
  saveWorkspaceStorage,
  type Pk3WorkspaceStorage,
} from '@/lib/storage/pk3BoxStorage';
import { fetchPokemonDetail } from '@/services/pokemonService';
import type { Pk3Document, Pk3EditableData } from '@/types/pk3';
import type { DetailedPokemon } from '@/types/pokemon';
import { ArrowUpDown } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PartyAndBoxPanel } from './components/PartyAndBoxPanel';
import { Pk3EditorModal } from './components/Pk3EditorModal';
import { TradeCenterView, type TradeControls } from './components/TradeCenterView';
import { WatchSyncModal, type WatchSyncCandidate } from './components/WatchSyncModal';
import { WirelessAdapterPanel } from './components/WirelessAdapterPanel';

function compactPartySlots(party: (string | null)[]): (string | null)[] {
  const active: (string | null)[] = party.filter((s): s is string => Boolean(s));
  while (active.length < 6) active.push(null);
  return active.slice(0, 6);
}

type SelectedLocation =
  | { area: 'party'; index: number }
  | { area: 'box'; id: string }
  | null;

export default function Pk3EditorPage() {
  const { pokemonList } = usePokemonContext();
  const { moveList } = useMoveContext();

  const [workspace, setWorkspace] = useState<Pk3WorkspaceStorage>(() => loadWorkspaceStorage());
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocation>(null);
  const [tradeControls, setTradeControls] = useState<TradeControls | null>(null);
  const [watchSyncOpen, setWatchSyncOpen] = useState(false);

  // ESP32 / Switch LDN state
  const [espDevice, setEspDevice] = useState<EspDevice | null>(null);
  const [espInfo, setEspInfo] = useState<EspDeviceInfo | null>(null);
  const [keyStatus, setKeyStatus] = useState<KeyStatusFlags | null>(null);

  // Selected Pokémon editing state
  const [doc, setDoc] = useState<Pk3Document | null>(null);
  const [edited, setEdited] = useState<Pk3EditableData | null>(null);
  const [pokemonDetail, setPokemonDetail] = useState<DetailedPokemon | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Track original bytes of the currently selected Pokémon for "還原"
  const originalSelectedHexRef = useRef<string | null>(null);
  const autoDownloadRef = useRef(workspace.autoDownloadReceived);
  autoDownloadRef.current = workspace.autoDownloadReceived;

  const espDeviceRef = useRef<EspDevice | null>(null);
  espDeviceRef.current = espDevice;

  // Close ESP32 serial port when leaving /pocket page
  useEffect(() => {
    return () => {
      espDeviceRef.current?.close().catch(() => {});
    };
  }, []);

  // Persist workspace changes
  useEffect(() => {
    saveWorkspaceStorage(workspace);
  }, [workspace]);

  // Resolve currently selected hex from workspace
  const selectedHex = useMemo(() => {
    if (!selectedLocation) return null;
    if (selectedLocation.area === 'party') {
      return workspace.party[selectedLocation.index] ?? null;
    }
    return workspace.box.find((b) => b.id === selectedLocation.id)?.hex ?? null;
  }, [selectedLocation, workspace]);

  // Load Pk3Document whenever selection changes
  useEffect(() => {
    if (!selectedHex) {
      setDoc(null);
      setEdited(null);
      originalSelectedHexRef.current = null;
      return;
    }
    try {
      const parsed = parsePk3(hexToBytes(selectedHex));
      setDoc(parsed);
      setEdited(structuredClone(parsed.editable));
      originalSelectedHexRef.current = selectedHex;
    } catch {
      setDoc(null);
      setEdited(null);
    }
    // Only re-initialize editor when switching which slot/box entry is selected
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLocation]);

  const pokemonBase = useMemo(() => {
    if (!doc) return undefined;
    return pokemonList.find((p) => p.pid === doc.readOnly.nationalId);
  }, [doc, pokemonList]);

  useEffect(() => {
    if (!doc) {
      setPokemonDetail(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    fetchPokemonDetail(String(doc.readOnly.nationalId))
      .then((detail) => {
        if (!cancelled) setPokemonDetail(detail);
      })
      .catch(() => {
        if (!cancelled) setPokemonDetail(null);
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [doc]);

  const validation = useMemo(() => {
    if (!doc || !edited) return null;
    return validatePk3Edits(doc, edited, pokemonDetail);
  }, [doc, edited, pokemonDetail]);

  const isDirty = useMemo(() => {
    if (!doc || !edited) return false;
    return JSON.stringify(edited) !== JSON.stringify(doc.editable);
  }, [doc, edited]);

  // Auto-sync valid edits back into the selected party slot / box entry so Switch trades always use latest edits
  const updateEditedAndSync = (nextEdited: Pk3EditableData) => {
    setEdited(nextEdited);
    if (!doc || !selectedLocation) return;
    const check = validatePk3Edits(doc, nextEdited, pokemonDetail);
    if (!check.valid) return;

    const outBytes = serializePk3(doc, nextEdited);
    const nextHex = bytesToHex(outBytes);
    setWorkspace((prev) => {
      if (selectedLocation.area === 'party') {
        const nextParty = [...prev.party];
        nextParty[selectedLocation.index] = nextHex;
        return { ...prev, party: nextParty };
      }
      return {
        ...prev,
        box: prev.box.map((b) => (b.id === selectedLocation.id ? { ...b, hex: nextHex } : b)),
      };
    });
  };

  const handleAddPk3Bytes = (bytes: Uint8Array, source: 'preset' | 'upload') => {
    if (tradeControls?.inSession) return;
    const parsed = parsePk3(bytes);
    const hex = bytesToHex(parsed.raw80);
    const emptyIdx = workspace.party.findIndex((s) => s === null);
    if (emptyIdx >= 0) {
      setWorkspace((prev) => {
        const nextParty = [...prev.party];
        nextParty[emptyIdx] = hex;
        return { ...prev, party: nextParty };
      });
    } else {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setWorkspace((prev) => ({
        ...prev,
        box: [{ id, hex, addedAt: Date.now(), source }, ...prev.box],
      }));
    }
  };

  const handleMovePartyToBox = (index: number) => {
    if (tradeControls?.inSession) return;
    const hex = workspace.party[index];
    if (!hex) return;
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setWorkspace((prev) => {
      const nextParty = [...prev.party];
      nextParty[index] = null;
      return {
        ...prev,
        party: compactPartySlots(nextParty),
        box: [{ id, hex, addedAt: Date.now(), source: 'upload' }, ...prev.box],
      };
    });
    if (selectedLocation?.area === 'party') {
      if (selectedLocation.index === index) {
        setSelectedLocation({ area: 'box', id });
      } else if (selectedLocation.index > index) {
        setSelectedLocation({ area: 'party', index: selectedLocation.index - 1 });
      }
    }
  };

  const handleMoveBoxToParty = (id: string) => {
    if (tradeControls?.inSession) return;
    const entry = workspace.box.find((b) => b.id === id);
    const emptyIdx = workspace.party.findIndex((s) => s === null);
    if (!entry || emptyIdx < 0) return;
    setWorkspace((prev) => {
      const nextParty = [...prev.party];
      nextParty[emptyIdx] = entry.hex;
      return {
        ...prev,
        party: nextParty,
        box: prev.box.filter((b) => b.id !== id),
      };
    });
    if (selectedLocation?.area === 'box' && selectedLocation.id === id) {
      setSelectedLocation({ area: 'party', index: emptyIdx });
    }
  };

  const handleRemovePartySlot = (index: number) => {
    if (tradeControls?.inSession) return;
    const nextRaw = [...workspace.party];
    nextRaw[index] = null;
    const compacted = compactPartySlots(nextRaw);

    setWorkspace((prev) => ({
      ...prev,
      party: compacted,
    }));

    if (selectedLocation?.area === 'party') {
      if (selectedLocation.index === index) {
        const nextCount = compacted.filter(Boolean).length;
        setSelectedLocation(
          nextCount > 0 ? { area: 'party', index: Math.min(index, nextCount - 1) } : null,
        );
      } else if (selectedLocation.index > index) {
        setSelectedLocation({ area: 'party', index: selectedLocation.index - 1 });
      }
    }
  };

  const handleRemoveBoxEntry = (id: string) => {
    setWorkspace((prev) => ({
      ...prev,
      box: prev.box.filter((b) => b.id !== id),
    }));
    if (selectedLocation?.area === 'box' && selectedLocation.id === id) {
      const fallback = workspace.party.findIndex(Boolean);
      setSelectedLocation(fallback >= 0 ? { area: 'party', index: fallback } : null);
    }
  };

  const handleTradeReceived = (slot: number, receivedPk3Bytes: Uint8Array) => {
    const parsed = parsePk3(receivedPk3Bytes);
    const hex = bytesToHex(parsed.raw80);
    setWorkspace((prev) => {
      const nextParty = [...prev.party];
      nextParty[slot] = hex;
      return { ...prev, party: nextParty };
    });

    if (autoDownloadRef.current) {
      const base = pokemonList.find((p) => p.pid === parsed.readOnly.nationalId);
      const namePart = base?.name.en ?? `Pokemon_${parsed.readOnly.nationalId}`;
      downloadPk3File(
        parsed.raw80,
        `${String(parsed.readOnly.nationalId).padStart(3, '0')}_${namePart}_Lv${parsed.readOnly.level}_received.pk3`,
      );
    }
  };

  const handleBackupOpponentParty = (pk3List: Uint8Array[]) => {
    const now = Date.now();
    const newEntries = pk3List.map((bytes, i) => ({
      id: `${now}_${i}_${Math.random().toString(36).slice(2, 7)}`,
      hex: bytesToHex(parsePk3(bytes).raw80),
      addedAt: now,
      source: 'switch' as const,
    }));
    setWorkspace((prev) => ({
      ...prev,
      box: [...newEntries, ...prev.box],
    }));
  };

  const handleResetEdits = () => {
    if (!doc) return;
    updateEditedAndSync(structuredClone(doc.editable));
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kanto_pk3_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as Pk3WorkspaceStorage;
      if (Array.isArray(parsed.party) && parsed.party.length === 6) {
        setWorkspace(parsed);
        const firstIdx = parsed.party.findIndex(Boolean);
        setSelectedLocation(firstIdx >= 0 ? { area: 'party', index: firstIdx } : null);
      }
    } catch {
      // Ignore malformed JSON
    }
  };

  const isAdapterReady = Boolean(espDevice?.attached && espInfo && keyStatus?.complete);

  const watchSyncCandidates = useMemo<WatchSyncCandidate[]>(() => {
    const out: WatchSyncCandidate[] = [];
    workspace.party.forEach((hex, idx) => {
      if (!hex) return;
      try {
        out.push({ label: `隊伍 #${idx + 1}`, doc: parsePk3(hexToBytes(hex)) });
      } catch {
        // Skip invalid entry
      }
    });
    workspace.box.forEach((entry, idx) => {
      try {
        out.push({ label: `電腦箱 #${idx + 1}`, doc: parsePk3(hexToBytes(entry.hex)) });
      } catch {
        // Skip invalid entry
      }
    });
    return out;
  }, [workspace.party, workspace.box]);

  const handleApplyWatchReturn = (bytes80: Uint8Array, returnedDoc: Pk3Document) => {
    const nextHex = bytesToHex(bytes80);
    const targetPid = returnedDoc.readOnly.pid >>> 0;
    const targetOtid = returnedDoc.readOnly.otid >>> 0;

    let updatedExisting = false;
    setWorkspace((prev) => {
      const nextParty = prev.party.map((hex) => {
        if (!hex || updatedExisting) return hex;
        try {
          const parsed = parsePk3(hexToBytes(hex));
          if ((parsed.readOnly.pid >>> 0) === targetPid && (parsed.readOnly.otid >>> 0) === targetOtid) {
            updatedExisting = true;
            return nextHex;
          }
        } catch {
          // Ignore
        }
        return hex;
      });

      const nextBox = prev.box.map((entry) => {
        if (updatedExisting) return entry;
        try {
          const parsed = parsePk3(hexToBytes(entry.hex));
          if ((parsed.readOnly.pid >>> 0) === targetPid && (parsed.readOnly.otid >>> 0) === targetOtid) {
            updatedExisting = true;
            return { ...entry, hex: nextHex };
          }
        } catch {
          // Ignore
        }
        return entry;
      });

      if (updatedExisting) {
        return { ...prev, party: nextParty, box: nextBox };
      }

      // Not found in existing slots: add to first empty party slot or box
      const emptyIdx = nextParty.findIndex((s) => s === null);
      if (emptyIdx >= 0) {
        const appended = [...nextParty];
        appended[emptyIdx] = nextHex;
        return { ...prev, party: compactPartySlots(appended) };
      }
      return {
        ...prev,
        box: [
          ...nextBox,
          {
            id: `watch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            hex: nextHex,
            addedAt: Date.now(),
            source: 'upload',
          },
        ],
      };
    });
  };

  return (
    <div className='mx-auto max-w-4xl space-y-4 pt-12 pb-8 sm:space-y-5 sm:py-4'>
      <PageViewToggle />

      {/* Top: ESP32 Wireless Adapter */}
      <WirelessAdapterPanel
        device={espDevice}
        deviceInfo={espInfo}
        keyStatus={keyStatus}
        onConnected={(dev, info, keys) => {
          setEspDevice(dev);
          setEspInfo(info);
          setKeyStatus(keys);
        }}
        onDisconnected={() => {
          setEspDevice(null);
          setEspInfo(null);
          setKeyStatus(null);
        }}
        onKeyStatusUpdated={(keys) => setKeyStatus(keys)}
      />

      {/* 2F Switch Trade Center + Linked Party & Box */}
      <div className={tradeControls?.inSession ? 'space-y-0' : 'space-y-4 sm:space-y-5'}>
        <TradeCenterView
          device={espDevice}
          isAdapterReady={isAdapterReady}
          partyHex={workspace.party}
          autoDownloadReceived={workspace.autoDownloadReceived}
          pokemonList={pokemonList}
          onToggleAutoDownload={(next) =>
            setWorkspace((prev) => ({ ...prev, autoDownloadReceived: next }))
          }
          onTradeReceived={handleTradeReceived}
          onSelectForEdit={(slot) => {
            setSelectedLocation({ area: 'party', index: slot });
          }}
          onTradeControlsChange={setTradeControls}
          onBackupOpponentParty={handleBackupOpponentParty}
        />

        {/* Visual Link Cable Connector when in trade session */}
        {tradeControls?.inSession && (
          <div className='flex flex-col items-center'>
            <div className='h-3 w-0.5 bg-[#34925e]/60' />
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1 text-[11px] font-bold shadow-xs ${
                tradeControls.isTradingAnim
                  ? 'border-amber-400 bg-amber-50 text-amber-800'
                  : tradeControls.inTradeMenu
                    ? 'border-[#0d9488] bg-[#dcf1f1] text-[#115e59]'
                    : 'border-[#34925e]/50 bg-white text-slate-600'
              }`}
            >
              <ArrowUpDown
                className={`h-3.5 w-3.5 ${
                  tradeControls.isTradingAnim || tradeControls.inTradeMenu
                    ? 'animate-pulse text-[#0d9488]'
                    : 'text-slate-400'
                }`}
              />
              <span>
                {tradeControls.isTradingAnim
                  ? '通訊交換進行中...'
                  : tradeControls.inTradeMenu
                    ? '交換桌已連線 · 點擊下方送出'
                    : '2F 交換中心連線中'}
              </span>
            </div>
            <div className='h-3 w-0.5 bg-[#34925e]/60' />
          </div>
        )}

        <PartyAndBoxPanel
          partyHex={workspace.party}
          box={workspace.box}
          selectedLocation={selectedLocation}
          pokemonList={pokemonList}
          tradeControls={tradeControls}
          onSelectPartySlot={(index) => {
            setSelectedLocation({ area: 'party', index });
          }}
          onSelectBoxEntry={(id) => {
            setSelectedLocation({ area: 'box', id });
          }}
          onClearSelection={() => setSelectedLocation(null)}
          onAddPk3Bytes={handleAddPk3Bytes}
          onMovePartyToBox={handleMovePartyToBox}
          onMoveBoxToParty={handleMoveBoxToParty}
          onRemovePartySlot={handleRemovePartySlot}
          onRemoveBoxEntry={handleRemoveBoxEntry}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onOpenWatchSync={() => setWatchSyncOpen(true)}
        />
      </div>

      {/* Garmin Watch Sync Modal */}
      {watchSyncOpen && (
        <WatchSyncModal
          candidates={watchSyncCandidates}
          pokemonList={pokemonList}
          onApplyWatchReturn={handleApplyWatchReturn}
          onClose={() => setWatchSyncOpen(false)}
        />
      )}

      {/* Tabbed Popup Editor */}
      {selectedLocation && doc && edited && (
        <Pk3EditorModal
          doc={doc}
          edited={edited}
          pokemonBase={pokemonBase}
          pokemonDetail={pokemonDetail}
          detailLoading={detailLoading}
          moveList={moveList}
          validation={validation}
          canReset={isDirty}
          onChange={updateEditedAndSync}
          onResetEdits={handleResetEdits}
          onClose={() => setSelectedLocation(null)}
        />
      )}
    </div>
  );
}
