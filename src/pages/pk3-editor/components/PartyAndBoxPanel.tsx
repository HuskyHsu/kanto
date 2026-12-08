import { useLanguage } from '@/contexts/LanguageContext';
import { getGen3Item } from '@/data/gen3/items';
import { parsePk3, Pk3ParseError } from '@/lib/pk3/parser';
import { buildPresetPk3, GEN1_PRESETS, type PresetCategory } from '@/lib/pk3/presets';
import { bytesToHex, downloadPk3File, hexToBytes, type StoredBoxEntry } from '@/lib/storage/pk3BoxStorage';
import { cn } from '@/lib/utils';
import type { Pk3Document } from '@/types/pk3';
import type { Pokemon } from '@/types/pokemon';
import {
  ArrowUpFromLine,
  Box,
  Download,
  Package,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

interface PartyAndBoxPanelProps {
  partyHex: (string | null)[];
  box: StoredBoxEntry[];
  selectedLocation: { area: 'party'; index: number } | { area: 'box'; id: string } | null;
  pokemonList: Pokemon[];
  onSelectPartySlot: (index: number) => void;
  onSelectBoxEntry: (id: string) => void;
  onAddPk3Bytes: (bytes: Uint8Array, source: 'preset' | 'upload') => void;
  onMovePartyToBox: (index: number) => void;
  onMoveBoxToParty: (id: string) => void;
  onRemovePartySlot: (index: number) => void;
  onRemoveBoxEntry: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

const PRESET_GROUPS: { key: PresetCategory; label: string }[] = [
  { key: 'starter', label: '御三家' },
  { key: 'ditto', label: '百變怪' },
  { key: 'fossil', label: '化石' },
  { key: 'dojo', label: '格鬥道場' },
  { key: 'gift', label: '禮物' },
];

const EXCLUSIVE_PAIRS: readonly [string, string][] = [
  ['ekans', 'sandshrew'],
  ['oddish', 'bellsprout'],
  ['psyduck', 'slowpoke'],
  ['growlithe', 'vulpix'],
  ['shellder', 'staryu'],
  ['scyther', 'pinsir'],
  ['electabuzz', 'magmar'],
];

export function PartyAndBoxPanel({
  partyHex,
  box,
  selectedLocation,
  pokemonList,
  onSelectPartySlot,
  onSelectBoxEntry,
  onAddPk3Bytes,
  onMovePartyToBox,
  onMoveBoxToParty,
  onRemovePartySlot,
  onRemoveBoxEntry,
  onExportBackup,
  onImportBackup,
}: PartyAndBoxPanelProps) {
  const { displayLanguage } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [showPresets, setShowPresets] = useState(false);
  const [showBox, setShowBox] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const pokemonMap = useMemo(
    () => new Map(pokemonList.map((p) => [p.pid, p])),
    [pokemonList],
  );

  const parsedParty = useMemo(
    () =>
      partyHex.map((hex) => {
        if (!hex) return null;
        try {
          return parsePk3(hexToBytes(hex));
        } catch {
          return null;
        }
      }),
    [partyHex],
  );

  const parsedBox = useMemo(
    () =>
      box
        .map((entry) => {
          try {
            return { entry, doc: parsePk3(hexToBytes(entry.hex)) };
          } catch {
            return null;
          }
        })
        .filter((x): x is { entry: StoredBoxEntry; doc: Pk3Document } => x !== null),
    [box],
  );

  const partyCount = parsedParty.filter(Boolean).length;

  const handleUploadFile = async (file: File) => {
    setUploadError(null);
    try {
      const buf = await file.arrayBuffer();
      parsePk3(buf); // Validate before adding
      onAddPk3Bytes(new Uint8Array(buf), 'upload');
    } catch (err) {
      setUploadError(
        err instanceof Pk3ParseError ? err.message : '無法讀取 .pk3 檔案，請確認格式是否正確。',
      );
    }
  };

  const handleDownloadDoc = (doc: Pk3Document, rawHex: string) => {
    const base = pokemonMap.get(doc.readOnly.nationalId);
    const namePart = base?.name.en ?? `Pokemon_${doc.readOnly.nationalId}`;
    downloadPk3File(
      hexToBytes(rawHex),
      `${String(doc.readOnly.nationalId).padStart(3, '0')}_${namePart}_Lv${doc.readOnly.level}.pk3`,
    );
  };

  return (
    <div className='overflow-hidden rounded-2xl border-2 border-[#34925e] bg-white shadow-[3px_3px_0_0_rgba(52,146,94,0.18)]'>
      {/* Header */}
      <div className='flex flex-wrap items-center justify-between gap-2 border-b border-teal-100 bg-[#dcf1f1]/70 px-4 py-3'>
        <div>
          <div className='flex items-center gap-2'>
            <h2 className='text-sm font-bold text-[#115e59] sm:text-base'>同行隊伍與電腦箱</h2>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[11px] font-bold',
                partyCount >= 2
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800',
              )}
            >
              隊伍 {partyCount}/6{partyCount < 2 ? '（交換至少需 2 隻）' : ''}
            </span>
          </div>
          <p className='text-[11px] text-slate-500'>點選任一隻寶可夢即可於下方微調能力、招式與道具</p>
        </div>

        <div className='flex flex-wrap items-center gap-1.5'>
          <input
            ref={fileInputRef}
            type='file'
            accept='.pk3'
            className='hidden'
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleUploadFile(f);
              e.target.value = '';
            }}
          />
          <button
            type='button'
            onClick={() => fileInputRef.current?.click()}
            className='inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#115e59] hover:bg-teal-50'
          >
            <Upload className='h-3.5 w-3.5' />
            上傳 .pk3
          </button>

          <button
            type='button'
            onClick={() => setShowPresets((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
              showPresets
                ? 'border-[#0d9488] bg-[#0d9488] text-white'
                : 'border-teal-300 bg-white text-[#115e59] hover:bg-teal-50',
            )}
          >
            <Plus className='h-3.5 w-3.5' />
            領取預設
          </button>

          <button
            type='button'
            onClick={() => setShowBox((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
              showBox
                ? 'border-[#0d9488] bg-[#0d9488] text-white'
                : 'border-teal-300 bg-white text-[#115e59] hover:bg-teal-50',
            )}
          >
            <Box className='h-3.5 w-3.5' />
            電腦箱 ({parsedBox.length})
          </button>
        </div>
      </div>

      {uploadError && (
        <div className='border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700'>
          {uploadError}
        </div>
      )}

      {/* 6 Party Slots */}
      <div className='grid grid-cols-2 gap-2.5 p-3.5 sm:grid-cols-3 md:grid-cols-6'>
        {parsedParty.map((doc, idx) => {
          const isSelected =
            selectedLocation?.area === 'party' && selectedLocation.index === idx;
          if (!doc) {
            return (
              <button
                key={idx}
                type='button'
                onClick={() => setShowPresets(true)}
                className='flex min-h-[92px] flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/50 p-2 text-slate-400 transition-colors hover:border-teal-300 hover:bg-teal-50/30 hover:text-[#0d9488]'
              >
                <Plus className='h-4 w-4' />
                <span className='text-[11px] font-medium'>空槽 #{idx + 1}</span>
              </button>
            );
          }

          const base = pokemonMap.get(doc.readOnly.nationalId);
          const item = getGen3Item(doc.editable.heldItemId);
          const hex = partyHex[idx]!;

          return (
            <div
              key={idx}
              onClick={() => onSelectPartySlot(idx)}
              className={cn(
                'group relative flex cursor-pointer flex-col justify-between rounded-xl border-2 p-2 transition-all',
                isSelected
                  ? 'border-[#0d9488] bg-teal-50/70 shadow-sm'
                  : 'border-slate-200 bg-white hover:border-teal-300',
              )}
            >
              <div className='flex items-start justify-between'>
                <span className='rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-500'>
                  #{idx + 1}
                </span>
                <div className='flex items-center gap-1'>
                  {doc.readOnly.isShiny && <Sparkles className='h-3 w-3 text-amber-500' />}
                  <button
                    type='button'
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownloadDoc(doc, hex);
                    }}
                    className='rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-[#0d9488]'
                    title='下載 .pk3'
                  >
                    <Download className='h-3 w-3' />
                  </button>
                  <button
                    type='button'
                    onClick={(e) => {
                      e.stopPropagation();
                      onMovePartyToBox(idx);
                      setShowBox(true);
                    }}
                    className='rounded p-0.5 text-slate-400 hover:bg-teal-100 hover:text-[#115e59]'
                    title='移至電腦箱'
                  >
                    <Box className='h-3 w-3' />
                  </button>
                  <button
                    type='button'
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemovePartySlot(idx);
                    }}
                    className='rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600'
                    title='刪除'
                  >
                    <Trash2 className='h-3 w-3' />
                  </button>
                </div>
              </div>

              <div className='my-1 flex items-center gap-2'>
                <img
                  src={`${import.meta.env.BASE_URL}images/pmIcon/${doc.readOnly.nationalId}.png`}
                  alt={base?.name.zh ?? `#${doc.readOnly.nationalId}`}
                  className='h-10 w-10 shrink-0 object-contain'
                  style={{ imageRendering: 'pixelated' }}
                />
                <div className='min-w-0'>
                  <div className='truncate text-xs font-bold text-slate-800'>
                    {base?.name.zh ?? `#${doc.readOnly.nationalId}`}
                  </div>
                  <div className='text-[10px] font-semibold text-[#0d9488]'>
                    Lv.{doc.readOnly.level}
                  </div>
                </div>
              </div>

              <div className='truncate text-[10px] text-slate-500'>
                {doc.editable.heldItemId > 0 ? (
                  <span className='inline-flex items-center gap-0.5 text-amber-700'>
                    <Package className='h-2.5 w-2.5 shrink-0' />
                    {item ? item.name.zh : `#${doc.editable.heldItemId}`}
                  </span>
                ) : (
                  <span className='text-slate-400'>無攜帶道具</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Presets Drawer */}
      {showPresets && (
        <div className='border-t border-teal-100 bg-slate-50/80 p-3 space-y-2'>
          <div className='flex items-center justify-between'>
            <span className='text-xs font-bold text-[#115e59]'>
              預設寶可夢（點擊加入隊伍 · 國籍：{displayLanguage === 'ja' ? '日文' : '英文'}）
            </span>
            <button
              type='button'
              onClick={() => setShowPresets(false)}
              className='text-xs text-slate-500 hover:text-slate-700'
            >
              收合
            </button>
          </div>

          <div className='space-y-1.5'>
            {PRESET_GROUPS.map((group) => {
              const items = GEN1_PRESETS.filter((p) => p.category === group.key);
              return (
                <div key={group.key} className='flex flex-wrap items-center gap-1.5'>
                  <span className='w-14 shrink-0 text-[11px] font-semibold text-slate-500'>
                    {group.label}
                  </span>
                  <div className='flex flex-wrap gap-1.5'>
                    {items.map((preset) => (
                      <button
                        key={preset.id}
                        type='button'
                        onClick={() =>
                          onAddPk3Bytes(buildPresetPk3(preset.id, displayLanguage), 'preset')
                        }
                        className='inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 shadow-2xs transition-colors hover:border-[#0d9488] hover:bg-teal-50/50'
                      >
                        <img
                          src={`${import.meta.env.BASE_URL}images/pmIcon/${preset.nationalId}.png`}
                          alt={preset.nameZh}
                          className='h-5 w-5 object-contain'
                          style={{ imageRendering: 'pixelated' }}
                        />
                        <span>{preset.nameZh}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Paired FireRed / LeafGreen Exclusives (compact) */}
            <div className='flex flex-col gap-1.5 sm:flex-row sm:items-start'>
              <span className='w-14 shrink-0 pt-1 text-[11px] font-semibold text-slate-500'>
                版本限定
              </span>
              <div className='flex flex-wrap gap-1.5'>
                {EXCLUSIVE_PAIRS.map(([frId, lgId]) => {
                  const fr = GEN1_PRESETS.find((p) => p.id === frId);
                  const lg = GEN1_PRESETS.find((p) => p.id === lgId);
                  if (!fr || !lg) return null;
                  return (
                    <div
                      key={`${frId}-${lgId}`}
                      className='inline-flex items-center gap-1 rounded-lg border border-slate-200/90 bg-white p-1'
                    >
                      <button
                        type='button'
                        onClick={() =>
                          onAddPk3Bytes(buildPresetPk3(fr.id, displayLanguage), 'preset')
                        }
                        title={`火紅限定 · ${fr.nameZh} Lv.${fr.level}`}
                        className='inline-flex items-center gap-1 rounded-md bg-rose-50/70 px-1.5 py-0.5 text-xs font-medium text-slate-800 transition-colors hover:bg-rose-100'
                      >
                        <span className='rounded bg-rose-500 px-1 text-[9px] font-bold text-white'>
                          紅
                        </span>
                        <img
                          src={`${import.meta.env.BASE_URL}images/pmIcon/${fr.nationalId}.png`}
                          alt={fr.nameZh}
                          className='h-5 w-5 object-contain'
                          style={{ imageRendering: 'pixelated' }}
                        />
                        <span>{fr.nameZh}</span>
                      </button>

                      <span className='text-[10px] text-slate-400'>⇄</span>

                      <button
                        type='button'
                        onClick={() =>
                          onAddPk3Bytes(buildPresetPk3(lg.id, displayLanguage), 'preset')
                        }
                        title={`葉綠限定 · ${lg.nameZh} Lv.${lg.level}`}
                        className='inline-flex items-center gap-1 rounded-md bg-emerald-50/70 px-1.5 py-0.5 text-xs font-medium text-slate-800 transition-colors hover:bg-emerald-100'
                      >
                        <span className='rounded bg-emerald-600 px-1 text-[9px] font-bold text-white'>
                          綠
                        </span>
                        <img
                          src={`${import.meta.env.BASE_URL}images/pmIcon/${lg.nationalId}.png`}
                          alt={lg.nameZh}
                          className='h-5 w-5 object-contain'
                          style={{ imageRendering: 'pixelated' }}
                        />
                        <span>{lg.nameZh}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PC Box Drawer */}
      {showBox && (
        <div className='border-t border-teal-100 bg-slate-50/80 p-3.5 space-y-3'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <span className='text-xs font-bold text-[#115e59]'>
              電腦儲存箱（本地暫存 · 可匯出備份）
            </span>
            <div className='flex items-center gap-1.5'>
              <input
                ref={backupInputRef}
                type='file'
                accept='.json'
                className='hidden'
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onImportBackup(f);
                  e.target.value = '';
                }}
              />
              <button
                type='button'
                onClick={onExportBackup}
                className='rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100'
              >
                匯出備份 JSON
              </button>
              <button
                type='button'
                onClick={() => backupInputRef.current?.click()}
                className='rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100'
              >
                匯入備份 JSON
              </button>
            </div>
          </div>

          {parsedBox.length === 0 ? (
            <div className='rounded-xl border border-dashed border-slate-200 bg-white py-6 text-center text-xs text-slate-400'>
              電腦箱目前為空；從 Switch 交換收到的寶可夢或隊伍移入的寶可夢會存放在此
            </div>
          ) : (
            <div className='grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6'>
              {parsedBox.map(({ entry, doc }) => {
                const base = pokemonMap.get(doc.readOnly.nationalId);
                const isSelected =
                  selectedLocation?.area === 'box' && selectedLocation.id === entry.id;
                return (
                  <div
                    key={entry.id}
                    onClick={() => onSelectBoxEntry(entry.id)}
                    className={cn(
                      'cursor-pointer rounded-xl border bg-white p-2 transition-all',
                      isSelected
                        ? 'border-[#0d9488] bg-teal-50/70'
                        : 'border-slate-200 hover:border-teal-300',
                    )}
                  >
                    <div className='flex items-center gap-1.5'>
                      <img
                        src={`${import.meta.env.BASE_URL}images/pmIcon/${doc.readOnly.nationalId}.png`}
                        alt={base?.name.zh ?? `#${doc.readOnly.nationalId}`}
                        className='h-9 w-9 object-contain'
                        style={{ imageRendering: 'pixelated' }}
                      />
                      <div className='min-w-0 flex-1'>
                        <div className='truncate text-xs font-bold text-slate-800'>
                          {base?.name.zh ?? `#${doc.readOnly.nationalId}`}
                        </div>
                        <div className='text-[10px] text-slate-500'>Lv.{doc.readOnly.level}</div>
                      </div>
                    </div>

                    <div className='mt-2 flex items-center justify-end gap-1 border-t border-slate-100 pt-1.5'>
                      <button
                        type='button'
                        disabled={partyCount >= 6}
                        onClick={(e) => {
                          e.stopPropagation();
                          onMoveBoxToParty(entry.id);
                        }}
                        className='inline-flex items-center gap-0.5 rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#115e59] hover:bg-teal-100 disabled:opacity-40'
                        title='放回同行隊伍'
                      >
                        <ArrowUpFromLine className='h-2.5 w-2.5' />
                        進隊伍
                      </button>
                      <button
                        type='button'
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadDoc(doc, bytesToHex(doc.raw80));
                        }}
                        className='rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                        title='下載 .pk3'
                      >
                        <Download className='h-3 w-3' />
                      </button>
                      <button
                        type='button'
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveBoxEntry(entry.id);
                        }}
                        className='rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600'
                        title='刪除'
                      >
                        <Trash2 className='h-3 w-3' />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
