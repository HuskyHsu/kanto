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
import { AlertTriangle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { EvEditor } from './components/EvEditor';
import { HeldItemEditor } from './components/HeldItemEditor';
import { MoveEditor } from './components/MoveEditor';
import { PartyAndBoxPanel } from './components/PartyAndBoxPanel';
import { Pk3SummaryCard } from './components/Pk3SummaryCard';
import { TradeCenterView } from './components/TradeCenterView';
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
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocation>(() => {
    const initial = loadWorkspaceStorage();
    const firstIdx = initial.party.findIndex(Boolean);
    return firstIdx >= 0 ? { area: 'party', index: firstIdx } : null;
  });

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
    const parsed = parsePk3(bytes);
    const hex = bytesToHex(parsed.raw80);
    const emptyIdx = workspace.party.findIndex((s) => s === null);
    if (emptyIdx >= 0) {
      setWorkspace((prev) => {
        const nextParty = [...prev.party];
        nextParty[emptyIdx] = hex;
        return { ...prev, party: nextParty };
      });
      setSelectedLocation({ area: 'party', index: emptyIdx });
    } else {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setWorkspace((prev) => ({
        ...prev,
        box: [{ id, hex, addedAt: Date.now(), source }, ...prev.box],
      }));
      setSelectedLocation({ area: 'box', id });
    }
  };

  const handleMovePartyToBox = (index: number) => {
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

  return (
    <div className='mx-auto max-w-4xl space-y-4 pt-12 pb-8 sm:space-y-5 sm:py-4'>
      <PageViewToggle />

      {/* Always-visible Party & Box Manager */}
      <PartyAndBoxPanel
        partyHex={workspace.party}
        box={workspace.box}
        selectedLocation={selectedLocation}
        pokemonList={pokemonList}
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
      />

      {/* 2F Switch Trade Center */}
      <div className='space-y-4'>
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
            document.getElementById('pk3-editor-section')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />
      </div>

      {/* Selected Pokémon Editor */}
      {!doc || !edited ? (
        <div
          id='pk3-editor-section'
          className='rounded-2xl border border-teal-200/80 bg-white/90 p-8 text-center text-sm text-slate-500'
        >
          請先在上方「同行隊伍與電腦箱」點選任一隻寶可夢，或上傳／領取 `.pk3` 檔案。
        </div>
      ) : (
        <div id='pk3-editor-section' className='space-y-4 sm:space-y-5'>
          <Pk3SummaryCard
            doc={doc}
            pokemonBase={pokemonBase}
            pokemonDetail={pokemonDetail}
            canReset={isDirty}
            onResetEdits={handleResetEdits}
          />

          <EvEditor
            evs={edited.evs}
            onChange={(evs) => updateEditedAndSync({ ...edited, evs })}
          />

          {detailLoading ? (
            <div className='rounded-2xl border border-teal-200/80 bg-white/90 p-5 text-sm text-slate-500'>
              正在載入該寶可夢的第三世代升級招式資料...
            </div>
          ) : (
            <MoveEditor
              moves={edited.moves}
              originalMoves={doc.editable.moves}
              currentLevel={doc.readOnly.level}
              pokemonDetail={pokemonDetail}
              moveList={moveList}
              onChange={(moves) => updateEditedAndSync({ ...edited, moves })}
            />
          )}

          <HeldItemEditor
            heldItemId={edited.heldItemId}
            originalHeldItemId={doc.editable.heldItemId}
            onChange={(heldItemId) => updateEditedAndSync({ ...edited, heldItemId })}
          />

          {validation && (validation.errors.length > 0 || validation.warnings.length > 0) && (
            <div className='space-y-3 rounded-2xl border border-teal-200/80 bg-white/95 p-4 shadow-sm sm:p-5'>
              {validation.errors.length > 0 && (
                <div className='space-y-1 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800'>
                  <div className='flex items-center gap-2 font-semibold'>
                    <AlertTriangle className='h-4 w-4 text-red-600' />
                    尚有未通過合法性檢查的項目（未通過前不會同步回隊伍）：
                  </div>
                  <ul className='list-disc space-y-0.5 pl-5 text-xs'>
                    {validation.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {validation.warnings.length > 0 && (
                <div className='space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800'>
                  {validation.warnings.map((w, i) => (
                    <p key={i}>• {w}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
