import { useLanguage } from '@/contexts/LanguageContext';
import { getGen3Item } from '@/data/gen3/items';
import { getGenderSymbol } from '@/lib/pk3/gender';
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
  Lock,
  MoreHorizontal,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Watch,
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { GenderSymbol } from './GenderSymbol';
import type { TradeControls } from './TradeCenterView';

import { useEffect, useMemo, useRef, useState } from 'react';

interface PartyAndBoxPanelProps {
  partyHex: (string | null)[];
  box: StoredBoxEntry[];
  selectedLocation: { area: 'party'; index: number } | { area: 'box'; id: string } | null;
  pokemonList: Pokemon[];
  tradeControls?: TradeControls | null;
  onSelectPartySlot: (index: number) => void;
  onSelectBoxEntry: (id: string) => void;
  onClearSelection?: () => void;
  onAddPk3Bytes: (bytes: Uint8Array, source: 'preset' | 'upload') => void;
  onMovePartyToBox: (index: number) => void;
  onMoveBoxToParty: (id: string) => void;
  onRemovePartySlot: (index: number) => void;
  onRemoveBoxEntry: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onOpenWatchSync?: () => void;
}

const PRESET_GROUPS: { key: string; label: string; categories: PresetCategory[] }[] = [
  { key: 'starter', label: '御三家', categories: ['starter'] },
  { key: 'fossil', label: '化石', categories: ['fossil'] },
  { key: 'special', label: '特殊', categories: ['ditto', 'gift'] },
  { key: 'dojo', label: '格鬥道場', categories: ['dojo'] },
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

const PokeballBadgeIcon = ({ className }: { className?: string }) => (
  <svg
    viewBox='0 0 24 24'
    className={cn('h-3 w-3 shrink-0', className)}
    fill='none'
    xmlns='http://www.w3.org/2000/svg'
    aria-hidden='true'
  >
    <path d='M2.5 12a9.5 9.5 0 0 1 19 0h-6.7a2.8 2.8 0 0 0-5.6 0H2.5z' fill='#ef4444' />
    <path d='M2.5 12a9.5 9.5 0 0 0 19 0h-6.7a2.8 2.8 0 0 1-5.6 0H2.5z' fill='#ffffff' />
    <circle cx='12' cy='12' r='9.5' stroke='#334155' strokeWidth='2' />
    <line x1='2.5' y1='12' x2='21.5' y2='12' stroke='#334155' strokeWidth='2' />
    <circle cx='12' cy='12' r='3' fill='#ffffff' stroke='#334155' strokeWidth='2' />
  </svg>
);

const Preset8BitIcon = ({ nationalId, alt }: { nationalId: number; alt: string }) => (
  <span
    role='img'
    aria-label={alt}
    className='relative inline-flex h-8 w-8 shrink-0 items-center justify-center'
  >
    <span
      style={{
        backgroundImage: `url(${import.meta.env.BASE_URL}images/pmIcon8Bit/${nationalId}.png)`,
        transform: 'scale(0.5)',
      }}
      className='switchingLeftRight pointer-events-none absolute top-[calc(50%-3px)] left-1/2 -translate-x-1/2 -translate-y-1/2'
    />
  </span>
);

type OpenMenuTarget =
  | {
      area: 'party';
      index: number;
      rect: { top: number; bottom: number; left: number; right: number };
    }
  | {
      area: 'box';
      id: string;
      rect: { top: number; bottom: number; left: number; right: number };
    };

interface CardActionItem {
  key: string;
  label: string;
  title: string;
  icon: typeof Download;
  disabled: boolean;
  danger?: boolean;
  hoverClassName: string;
  onSelect: () => void;
}

export function PartyAndBoxPanel({
  partyHex,
  box,
  selectedLocation,
  pokemonList,
  tradeControls,
  onSelectPartySlot,
  onSelectBoxEntry,
  onClearSelection,
  onAddPk3Bytes,
  onMovePartyToBox,
  onMoveBoxToParty,
  onRemovePartySlot,
  onRemoveBoxEntry,
  onExportBackup,
  onImportBackup,
  onOpenWatchSync,
}: PartyAndBoxPanelProps) {
  const { displayLanguage } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [showPresets, setShowPresets] = useState(false);
  const [showBox, setShowBox] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<OpenMenuTarget | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [openMenu]);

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
  const isPartyLocked = Boolean(tradeControls?.inSession);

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

  const getPartySlotActions = (idx: number, doc: Pk3Document, hex: string): CardActionItem[] => [
    {
      key: 'download',
      label: '下載 .pk3',
      title: '下載 .pk3',
      icon: Download,
      disabled: false,
      hoverClassName: 'text-slate-500 hover:bg-slate-100 hover:text-[#0d9488]',
      onSelect: () => handleDownloadDoc(doc, hex),
    },
    {
      key: 'move-to-box',
      label: '移至電腦箱',
      title: isPartyLocked ? '交換連線中，不可移動' : '移至電腦箱',
      icon: Box,
      disabled: isPartyLocked,
      hoverClassName: 'text-slate-500 hover:bg-teal-50 hover:text-[#115e59]',
      onSelect: () => {
        onMovePartyToBox(idx);
        setShowBox(true);
      },
    },
    {
      key: 'remove',
      label: '刪除',
      title: isPartyLocked ? '交換連線中，不可刪除' : '刪除',
      icon: Trash2,
      disabled: isPartyLocked,
      danger: true,
      hoverClassName: 'text-slate-500 hover:bg-rose-50 hover:text-rose-600',
      onSelect: () => onRemovePartySlot(idx),
    },
  ];

  const getBoxSlotActions = (entryId: string, doc: Pk3Document): CardActionItem[] => [
    {
      key: 'move-to-party',
      label: '放回同行隊伍',
      title: '放回同行隊伍',
      icon: ArrowUpFromLine,
      disabled: isPartyLocked || partyCount >= 6,
      hoverClassName: 'text-[#115e59] hover:bg-teal-50',
      onSelect: () => onMoveBoxToParty(entryId),
    },
    {
      key: 'download',
      label: '下載 .pk3',
      title: '下載 .pk3',
      icon: Download,
      disabled: false,
      hoverClassName: 'text-slate-500 hover:bg-slate-100 hover:text-[#0d9488]',
      onSelect: () => handleDownloadDoc(doc, bytesToHex(doc.raw80)),
    },
    {
      key: 'remove',
      label: '刪除',
      title: '刪除',
      icon: Trash2,
      disabled: false,
      danger: true,
      hoverClassName: 'text-slate-500 hover:bg-rose-50 hover:text-rose-600',
      onSelect: () => onRemoveBoxEntry(entryId),
    },
  ];

  const handleToggleMenu = (
    target: { area: 'party'; index: number } | { area: 'box'; id: string },
    triggerEl: HTMLElement,
  ) => {
    const isSame =
      openMenu &&
      openMenu.area === target.area &&
      (target.area === 'party'
        ? openMenu.area === 'party' && openMenu.index === target.index
        : openMenu.area === 'box' && openMenu.id === target.id);
    if (isSame) {
      setOpenMenu(null);
      return;
    }
    const r = triggerEl.getBoundingClientRect();
    setOpenMenu({
      ...target,
      rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right },
    });
  };

  const activeMenu = (() => {
    if (!openMenu) return null;
    if (openMenu.area === 'party') {
      const doc = parsedParty[openMenu.index];
      const hex = partyHex[openMenu.index];
      if (!doc || !hex) return null;
      const base = pokemonMap.get(doc.readOnly.nationalId);
      const pokemonName = base?.name.zh ?? `#${doc.readOnly.nationalId}`;
      const genderSymbol = getGenderSymbol(doc.readOnly.gender);
      return {
        rect: openMenu.rect,
        header: `${pokemonName}${genderSymbol} · Lv.${doc.readOnly.level}`,
        actions: getPartySlotActions(openMenu.index, doc, hex),
      };
    }
    const found = parsedBox.find((b) => b.entry.id === openMenu.id);
    if (!found) return null;
    const base = pokemonMap.get(found.doc.readOnly.nationalId);
    const pokemonName = base?.name.zh ?? `#${found.doc.readOnly.nationalId}`;
    const genderSymbol = getGenderSymbol(found.doc.readOnly.gender);
    return {
      rect: openMenu.rect,
      header: `${pokemonName}${genderSymbol} · Lv.${found.doc.readOnly.level}`,
      actions: getBoxSlotActions(found.entry.id, found.doc),
    };
  })();

  return (
    <div
      onClick={() => onClearSelection?.()}
      className='overflow-hidden rounded-2xl border-2 border-[#34925e] bg-white shadow-[3px_3px_0_0_rgba(52,146,94,0.18)]'
    >
      {/* Header */}
      <div className='flex flex-wrap items-center justify-between gap-2 border-b border-teal-100 bg-[#dcf1f1]/70 px-4 py-3'>
        <div>
          <div className='flex items-center gap-2'>
            <h2 className='text-sm font-bold text-[#115e59] sm:text-base'>同行隊伍與電腦箱</h2>
            {tradeControls?.inSession && (
              <span className='rounded-md bg-[#0d9488] px-1.5 py-0.5 text-[10px] font-bold text-white'>
                網頁
              </span>
            )}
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
            {isPartyLocked && (
              <span className='inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800'>
                <Lock className='h-3 w-3' />
                交換鎖定中
              </span>
            )}
          </div>
          <p className='text-[11px] text-slate-500'>點選任一隻寶可夢即可開啟微調視窗</p>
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
            disabled={isPartyLocked}
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            title={isPartyLocked ? '交換連線中，隊伍已鎖定' : '上傳 .pk3'}
            className='inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#115e59] hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-45'
          >
            <Upload className='h-3.5 w-3.5' />
            上傳 .pk3
          </button>

          <button
            type='button'
            disabled={isPartyLocked}
            onClick={(e) => {
              e.stopPropagation();
              setShowPresets((v) => !v);
            }}
            title={isPartyLocked ? '交換連線中，隊伍已鎖定' : '領取預設寶可夢'}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45',
              showPresets && !isPartyLocked
                ? 'border-[#0d9488] bg-[#0d9488] text-white'
                : 'border-teal-300 bg-white text-[#115e59] hover:bg-teal-50',
            )}
          >
            <Plus className='h-3.5 w-3.5' />
            領取預設
          </button>

          <button
            type='button'
            onClick={(e) => {
              e.stopPropagation();
              setShowBox((v) => !v);
            }}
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

          {onOpenWatchSync && (
            <button
              type='button'
              onClick={(e) => {
                e.stopPropagation();
                onOpenWatchSync();
              }}
              className='inline-flex items-center gap-1 rounded-lg border border-emerald-400 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100'
            >
              <Watch className='h-3.5 w-3.5' />
              手錶培育
            </button>
          )}
        </div>
      </div>

      {uploadError && (
        <div className='border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700'>
          {uploadError}
        </div>
      )}

      {tradeControls?.inTradeMenu && !tradeControls.isTradingAnim && (
        <div
          onClick={(e) => e.stopPropagation()}
          className='flex flex-wrap items-center justify-between gap-2 border-b border-teal-200 bg-teal-50/90 px-4 py-2 text-xs text-[#115e59]'
        >
          <span className='font-semibold'>
            已坐上 2F 交換桌 — 點擊下方卡片「送出交換」即可提供給 Switch
          </span>
          <button
            type='button'
            onClick={tradeControls.declineTrade}
            className='rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100'
          >
            取消 / 離開選單
          </button>
        </div>
      )}

      {/* 6 Party Slots */}
      <div className='grid grid-cols-3 gap-2 p-2.5 sm:gap-2.5 sm:p-3.5 lg:grid-cols-6'>
        {parsedParty.map((doc, idx) => {
          const isSelected =
            selectedLocation?.area === 'party' && selectedLocation.index === idx;
          if (!doc) {
            return (
              <button
                key={idx}
                type='button'
                disabled={isPartyLocked}
                onClick={(e) => {
                  e.stopPropagation();
                  setShowPresets(true);
                }}
                className='flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/50 p-1.5 text-slate-400 transition-colors hover:border-teal-300 hover:bg-teal-50/30 hover:text-[#0d9488] disabled:cursor-not-allowed disabled:opacity-50 sm:p-2'
              >
                <Plus className='h-4 w-4' />
                <span className='text-[10px] font-medium sm:text-[11px]'>空槽 #{idx + 1}</span>
              </button>
            );
          }

          const base = pokemonMap.get(doc.readOnly.nationalId);
          const pokemonName = base?.name.zh ?? `#${doc.readOnly.nationalId}`;
          const genderSymbol = getGenderSymbol(doc.readOnly.gender);
          const item = getGen3Item(doc.editable.heldItemId);
          const itemName = item ? item.name.zh : `#${doc.editable.heldItemId}`;
          const hex = partyHex[idx]!;
          const canOfferTrade = Boolean(tradeControls?.inTradeMenu && !tradeControls.isTradingAnim);
          const isOffered = Boolean(tradeControls?.inSession && tradeControls.offeredSlot === idx);
          const partyActions = getPartySlotActions(idx, doc, hex);
          const isMenuOpen = openMenu?.area === 'party' && openMenu.index === idx;

          return (
            <div
              key={idx}
              onClick={(e) => {
                e.stopPropagation();
                onSelectPartySlot(idx);
              }}
              title={`${pokemonName}${genderSymbol} · Lv.${doc.readOnly.level}${
                doc.editable.heldItemId > 0 ? ` · 攜帶：${itemName}` : ''
              }`}
              className={cn(
                'group relative aspect-square cursor-pointer overflow-hidden rounded-xl border-2 transition-all',
                isOffered
                  ? 'border-[#0d9488] bg-gradient-to-b from-teal-50 to-emerald-50 ring-2 ring-[#0d9488]/35 shadow-sm'
                  : isSelected
                    ? 'border-[#0d9488] bg-gradient-to-b from-teal-50/90 to-emerald-50/60 shadow-sm'
                    : 'border-slate-200 bg-gradient-to-b from-slate-50/70 to-white hover:border-teal-300 hover:from-teal-50/40',
              )}
            >
              {/* Main Subject: Large Centered Pixel Sprite */}
              <div className='flex h-full w-full items-center justify-center'>
                <img
                  src={`${import.meta.env.BASE_URL}images/pmIcon/${doc.readOnly.nationalId}.png`}
                  alt={pokemonName}
                  className='h-[74%] w-[74%] object-contain drop-shadow-[0_2px_3px_rgba(15,23,42,0.12)] transition-transform duration-150 group-hover:scale-110'
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>

              {/* Top-left overlay: Shiny + Held Item Icon (only when present) */}
              {(doc.readOnly.isShiny || doc.editable.heldItemId > 0) && (
                <div className='absolute top-1.5 left-1.5 flex items-center gap-1'>
                  {doc.readOnly.isShiny && (
                    <span
                      title='異色寶可夢'
                      className='shrink-0 rounded-md bg-amber-50/95 p-0.5 shadow-2xs ring-1 ring-amber-200/80 backdrop-blur-xs'
                    >
                      <Sparkles className='h-2.5 w-2.5 text-amber-500' />
                    </span>
                  )}
                  {doc.editable.heldItemId > 0 && (
                    <span
                      title={`攜帶道具：${itemName}`}
                      className='inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/85 shadow-2xs ring-1 ring-amber-200/70 backdrop-blur-xs'
                    >
                      {item ? (
                        <img
                          src={`${import.meta.env.BASE_URL}images/gen3Item/${doc.editable.heldItemId}.png`}
                          alt={itemName}
                          className='h-[30px] w-[30px] object-contain'
                          style={{ imageRendering: 'pixelated' }}
                        />
                      ) : (
                        <PokeballBadgeIcon className='h-4 w-4' />
                      )}
                    </span>
                  )}
                </div>
              )}

              {/* Top-right overlay: Floating Action Bar (hover-capable desktop) */}
              <div
                className={cn(
                  'absolute top-1.5 right-1.5 hidden h-8 items-center gap-0.5 rounded-lg bg-white/90 px-1 shadow-2xs ring-1 ring-slate-200/80 backdrop-blur-xs transition-opacity [@media(hover:hover)]:sm:flex',
                  isSelected
                    ? 'opacity-100'
                    : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100',
                )}
              >
                {partyActions.map((action) => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.key}
                      type='button'
                      disabled={action.disabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        action.onSelect();
                      }}
                      className={cn(
                        'rounded-md p-1 disabled:cursor-not-allowed disabled:opacity-30',
                        action.hoverClassName,
                      )}
                      title={action.title}
                    >
                      <Icon className='h-3.5 w-3.5' />
                    </button>
                  );
                })}
              </div>

              {/* Top-right overlay: Action Menu Trigger (mobile / non-hover touch devices) */}
              <button
                type='button'
                aria-label={`${pokemonName} 操作選單`}
                aria-expanded={isMenuOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleMenu({ area: 'party', index: idx }, e.currentTarget);
                }}
                className={cn(
                  'absolute top-1 right-1 flex h-7 w-7 items-center justify-center rounded-lg bg-white/90 text-slate-600 shadow-2xs ring-1 ring-slate-200/80 backdrop-blur-xs transition-colors active:bg-teal-50 [@media(hover:hover)]:sm:hidden',
                  isMenuOpen && 'bg-teal-50 text-[#0d9488] ring-[#0d9488]/40',
                )}
              >
                <MoreHorizontal className='h-4 w-4' />
              </button>

              {/* Bottom-center overlay: Gender + Level (+ trade offer button when sitting at trade table) */}
              <span
                className={cn(
                  'pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-xs font-extrabold tracking-tight text-[#0f766e] [text-shadow:0_1px_3px_rgba(255,255,255,1),0_0_6px_rgba(255,255,255,0.95)]',
                  canOfferTrade ? 'bottom-7' : 'bottom-2',
                )}
              >
                <GenderSymbol gender={doc.readOnly.gender} className='mr-0.5 text-[13px]' />
                Lv.{doc.readOnly.level}
              </span>

              {canOfferTrade && (
                <button
                  type='button'
                  onClick={(e) => {
                    e.stopPropagation();
                    tradeControls?.offerSlot(idx);
                  }}
                  className={cn(
                    'absolute inset-x-1.5 bottom-1.5 rounded-lg py-1 text-[10px] font-bold shadow-xs transition-colors sm:text-[11px]',
                    isOffered
                      ? 'bg-[#115e59] text-white'
                      : 'bg-[#0d9488] text-white hover:bg-[#115e59]',
                  )}
                >
                  {isOffered ? '已提供交換' : '送出交換'}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Presets Drawer */}
      {showPresets && !isPartyLocked && (
        <div
          onClick={(e) => e.stopPropagation()}
          className='border-t border-teal-100 bg-slate-50/80 p-3 space-y-2'
        >
          <div className='text-xs font-bold text-[#115e59]'>
            預設寶可夢（點擊加入隊伍 · 國籍：{displayLanguage === 'ja' ? '日文' : '英文'}）
          </div>

          <div className='space-y-2'>
            {/* Segmented Group Bars: [ Group Label | Mon 1 | Mon 2 ... ] */}
            <div className='flex flex-wrap items-center gap-2'>
              {PRESET_GROUPS.map((group) => {
                const items = GEN1_PRESETS.filter((p) => group.categories.includes(p.category));
                return (
                  <div
                    key={group.key}
                    className='inline-flex flex-wrap items-stretch divide-x divide-slate-200/80 overflow-hidden rounded-lg border border-slate-200/90 bg-white shadow-2xs'
                  >
                    <span className='flex items-center bg-slate-100/80 px-2.5 text-[11px] font-bold text-slate-600'>
                      {group.label}
                    </span>
                    {items.map((preset) => (
                      <button
                        key={preset.id}
                        type='button'
                        onClick={() =>
                          onAddPk3Bytes(buildPresetPk3(preset.id, displayLanguage), 'preset')
                        }
                        className='flex w-[98px] items-center justify-start gap-1 px-1.5 py-0.5 text-xs font-medium text-slate-800 transition-colors hover:bg-teal-50/70'
                      >
                        <Preset8BitIcon nationalId={preset.nationalId} alt={preset.nameZh} />
                        <span className='truncate'>{preset.nameZh}</span>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>

            {/* Paired FireRed / LeafGreen Exclusives (4-column uniform split cards) */}
            <div className='flex flex-col gap-1.5 border-t border-slate-200/70 pt-2 sm:flex-row sm:items-start'>
              <span className='w-12 shrink-0 pt-1.5 text-[11px] font-semibold text-slate-500'>
                版本限定
              </span>
              <div className='grid flex-1 grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3'>
                {EXCLUSIVE_PAIRS.map(([frId, lgId]) => {
                  const fr = GEN1_PRESETS.find((p) => p.id === frId);
                  const lg = GEN1_PRESETS.find((p) => p.id === lgId);
                  if (!fr || !lg) return null;
                  return (
                    <div
                      key={`${frId}-${lgId}`}
                      className='grid grid-cols-2 divide-x divide-slate-200/80 overflow-hidden rounded-lg border border-slate-200/90 bg-white shadow-2xs'
                    >
                      <button
                        type='button'
                        onClick={() =>
                          onAddPk3Bytes(buildPresetPk3(fr.id, displayLanguage), 'preset')
                        }
                        title={`火紅限定 · ${fr.nameZh} Lv.${fr.level}`}
                        className='flex items-center justify-start gap-1 bg-rose-50/90 px-2 py-0.5 text-xs font-medium text-rose-950 transition-colors hover:bg-rose-100'
                      >
                        <Preset8BitIcon nationalId={fr.nationalId} alt={fr.nameZh} />
                        <span className='truncate'>{fr.nameZh}</span>
                      </button>

                      <button
                        type='button'
                        onClick={() =>
                          onAddPk3Bytes(buildPresetPk3(lg.id, displayLanguage), 'preset')
                        }
                        title={`葉綠限定 · ${lg.nameZh} Lv.${lg.level}`}
                        className='flex items-center justify-start gap-1 bg-emerald-50/90 px-2 py-0.5 text-xs font-medium text-emerald-950 transition-colors hover:bg-emerald-100'
                      >
                        <Preset8BitIcon nationalId={lg.nationalId} alt={lg.nameZh} />
                        <span className='truncate'>{lg.nameZh}</span>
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
                onClick={(e) => {
                  e.stopPropagation();
                  onExportBackup();
                }}
                className='rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100'
              >
                匯出備份 JSON
              </button>
              <button
                type='button'
                disabled={isPartyLocked}
                onClick={(e) => {
                  e.stopPropagation();
                  backupInputRef.current?.click();
                }}
                className='rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40'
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
            <div className='grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-8'>
              {parsedBox.map(({ entry, doc }) => {
                const base = pokemonMap.get(doc.readOnly.nationalId);
                const pokemonName = base?.name.zh ?? `#${doc.readOnly.nationalId}`;
                const genderSymbol = getGenderSymbol(doc.readOnly.gender);
                const item = getGen3Item(doc.editable.heldItemId);
                const itemName = item ? item.name.zh : `#${doc.editable.heldItemId}`;
                const isSelected =
                  selectedLocation?.area === 'box' && selectedLocation.id === entry.id;
                const boxActions = getBoxSlotActions(entry.id, doc);
                const isMenuOpen = openMenu?.area === 'box' && openMenu.id === entry.id;
                return (
                  <div
                    key={entry.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectBoxEntry(entry.id);
                    }}
                    title={`${pokemonName}${genderSymbol} · Lv.${doc.readOnly.level}${
                      doc.editable.heldItemId > 0 ? ` · 攜帶：${itemName}` : ''
                    }`}
                    className={cn(
                      'group relative aspect-square cursor-pointer overflow-hidden rounded-xl border-2 transition-all',
                      isSelected
                        ? 'border-[#0d9488] bg-gradient-to-b from-teal-50/90 to-emerald-50/60 shadow-sm'
                        : 'border-slate-200 bg-gradient-to-b from-slate-50/70 to-white hover:border-teal-300 hover:from-teal-50/40',
                    )}
                  >
                    {/* Main Subject: Centered Pixel Sprite */}
                    <div className='flex h-full w-full items-center justify-center'>
                      <img
                        src={`${import.meta.env.BASE_URL}images/pmIcon/${doc.readOnly.nationalId}.png`}
                        alt={pokemonName}
                        className='h-[72%] w-[72%] object-contain drop-shadow-[0_2px_3px_rgba(15,23,42,0.12)] transition-transform duration-150 group-hover:scale-110'
                        style={{ imageRendering: 'pixelated' }}
                      />
                    </div>

                    {/* Top-left overlay: Shiny + Held Item Icon */}
                    {(doc.readOnly.isShiny || doc.editable.heldItemId > 0) && (
                      <div className='absolute top-1 left-1 flex items-center gap-0.5'>
                        {doc.readOnly.isShiny && (
                          <span
                            title='異色寶可夢'
                            className='shrink-0 rounded bg-amber-50/95 p-0.5 shadow-2xs ring-1 ring-amber-200/80 backdrop-blur-xs'
                          >
                            <Sparkles className='h-2.5 w-2.5 text-amber-500' />
                          </span>
                        )}
                        {doc.editable.heldItemId > 0 && (
                          <span
                            title={`攜帶道具：${itemName}`}
                            className='inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/85 shadow-2xs ring-1 ring-amber-200/70 backdrop-blur-xs'
                          >
                            {item ? (
                              <img
                                src={`${import.meta.env.BASE_URL}images/gen3Item/${doc.editable.heldItemId}.png`}
                                alt={itemName}
                                className='h-5 w-5 object-contain'
                              />
                            ) : (
                              <PokeballBadgeIcon className='h-3.5 w-3.5' />
                            )}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Top-right overlay: Compact Floating Action Bar (hover-capable desktop) */}
                    <div
                      className={cn(
                        'absolute top-1 right-1 hidden h-6 items-center gap-0.5 rounded-md bg-white/90 px-0.5 shadow-2xs ring-1 ring-slate-200/80 backdrop-blur-xs transition-opacity [@media(hover:hover)]:sm:flex',
                        isSelected
                          ? 'opacity-100'
                          : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100',
                      )}
                    >
                      {boxActions.map((action) => {
                        const Icon = action.icon;
                        return (
                          <button
                            key={action.key}
                            type='button'
                            disabled={action.disabled}
                            onClick={(e) => {
                              e.stopPropagation();
                              action.onSelect();
                            }}
                            className={cn(
                              'rounded p-0.5 disabled:opacity-40',
                              action.hoverClassName,
                            )}
                            title={action.title}
                          >
                            <Icon className='h-3 w-3' />
                          </button>
                        );
                      })}
                    </div>

                    {/* Top-right overlay: Action Menu Trigger (mobile / non-hover touch devices) */}
                    <button
                      type='button'
                      aria-label={`${pokemonName} 操作選單`}
                      aria-expanded={isMenuOpen}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleMenu({ area: 'box', id: entry.id }, e.currentTarget);
                      }}
                      className={cn(
                        'absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-md bg-white/90 text-slate-600 shadow-2xs ring-1 ring-slate-200/80 backdrop-blur-xs transition-colors active:bg-teal-50 [@media(hover:hover)]:sm:hidden',
                        isMenuOpen && 'bg-teal-50 text-[#0d9488] ring-[#0d9488]/40',
                      )}
                    >
                      <MoreHorizontal className='h-3.5 w-3.5' />
                    </button>

                    {/* Bottom-center overlay: Pure typographic Gender + Level */}
                    <span className='pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] font-extrabold tracking-tight text-[#0f766e] [text-shadow:0_1px_2px_rgba(255,255,255,1),0_0_4px_rgba(255,255,255,0.95)]'>
                      <GenderSymbol gender={doc.readOnly.gender} className='mr-0.5 text-[11px]' />
                      Lv.{doc.readOnly.level}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeMenu &&
        createPortal(
          <div
            className='fixed inset-0 z-50'
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(null);
            }}
          >
            {(() => {
              const menuWidth = 164;
              const estimatedHeight = 156;
              const margin = 8;
              const left = Math.min(
                Math.max(margin, activeMenu.rect.right - menuWidth),
                window.innerWidth - menuWidth - margin,
              );
              const spaceBelow = window.innerHeight - activeMenu.rect.bottom;
              const top =
                spaceBelow >= estimatedHeight + margin
                  ? activeMenu.rect.bottom + 6
                  : Math.max(margin, activeMenu.rect.top - estimatedHeight - 6);

              return (
                <div
                  role='menu'
                  onClick={(e) => e.stopPropagation()}
                  style={{ top, left, width: menuWidth }}
                  className='fixed overflow-hidden rounded-xl border border-slate-200 bg-white/95 shadow-lg ring-1 ring-slate-900/5 backdrop-blur-sm'
                >
                  <div className='truncate border-b border-slate-100 bg-slate-50/80 px-3 py-1.5 text-[11px] font-bold text-slate-500'>
                    {activeMenu.header}
                  </div>
                  <div className='p-1'>
                    {activeMenu.actions.map((action) => {
                      const Icon = action.icon;
                      return (
                        <button
                          key={action.key}
                          type='button'
                          role='menuitem'
                          disabled={action.disabled}
                          onClick={() => {
                            setOpenMenu(null);
                            action.onSelect();
                          }}
                          className={cn(
                            'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                            action.danger
                              ? 'text-rose-600 active:bg-rose-50'
                              : 'text-slate-700 active:bg-teal-50',
                          )}
                        >
                          <Icon className='h-3.5 w-3.5 shrink-0' />
                          <span>{action.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>,
          document.body,
        )}
    </div>
  );
}
