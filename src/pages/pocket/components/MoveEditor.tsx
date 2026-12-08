import { useLanguage } from '@/contexts/LanguageContext';
import { BgClass } from '@/lib/color';
import { calculateMaxPp } from '@/lib/pk3/serializer';
import type { Move } from '@/types/move';
import type { Pk3MoveSlot } from '@/types/pk3';
import type { DetailedPokemon, LevelUpMove } from '@/types/pokemon';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useMemo } from 'react';

interface MoveEditorProps {
  moves: [Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot];
  originalMoves: [Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot];
  currentLevel: number;
  pokemonDetail: DetailedPokemon | null;
  moveList: Move[];
  onChange: (next: [Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot]) => void;
}

const CATEGORY_LABEL: Record<string, string> = {
  Physical: '物理',
  Special: '特殊',
  Status: '變化',
};

export function MoveEditor({
  moves,
  originalMoves,
  currentLevel,
  pokemonDetail,
  moveList,
  onChange,
}: MoveEditorProps) {
  const { displayLanguage } = useLanguage();
  const moveMap = useMemo(() => new Map(moveList.map((m) => [m.id, m])), [moveList]);

  // Strictly current species level-up / reminder moves (level > 0, <= currentLevel, !isPreEvo)
  const allowedLevelMoves = useMemo(() => {
    if (!pokemonDetail) return [];
    const seen = new Set<number>();
    const list: LevelUpMove[] = [];
    for (const m of pokemonDetail.levelUpMoves) {
      if (!m.isPreEvo && m.level > 0 && m.level <= currentLevel && !seen.has(m.id)) {
        seen.add(m.id);
        list.push(m);
      }
    }
    return list.sort((a, b) => a.level - b.level || a.id - b.id);
  }, [pokemonDetail, currentLevel]);

  const allowedIdSet = useMemo(
    () => new Set(allowedLevelMoves.map((m) => m.id)),
    [allowedLevelMoves],
  );

  const originalMoveIds = useMemo(
    () => new Set(originalMoves.map((m) => m.moveId).filter((id) => id > 0)),
    [originalMoves],
  );

  const activeCount = moves.filter((m) => m.moveId > 0).length;

  const handleSelectMove = (slotIndex: number, newMoveId: number) => {
    const next = [...moves] as [Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot];
    if (newMoveId === 0) {
      next[slotIndex] = { moveId: 0, pp: 0, ppUps: 0 };
    } else {
      const moveInfo = moveMap.get(newMoveId);
      const basePp = moveInfo?.pp ?? 10;
      const keepUps = next[slotIndex]?.moveId === newMoveId ? next[slotIndex]!.ppUps : 0;
      next[slotIndex] = {
        moveId: newMoveId,
        ppUps: keepUps,
        pp: calculateMaxPp(basePp, keepUps),
      };
    }
    onChange(next);
  };

  const handleSwap = (i: number, j: number) => {
    const next = [...moves] as [Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot, Pk3MoveSlot];
    const tmp = next[i]!;
    next[i] = next[j]!;
    next[j] = tmp;
    onChange(next);
  };

  return (
    <div className='rounded-2xl border border-teal-200/80 bg-white/90 p-4 shadow-sm sm:p-5'>
      <div>
        <h3 className='text-base font-bold text-[#115e59]'>招式調整（等級與回憶招式）</h3>
        <p className='text-xs text-slate-500'>
          僅開放 Lv.{currentLevel} 以下升級／回憶招式（共 {allowedLevelMoves.length} 招）
        </p>
      </div>

      <div className='mt-3 space-y-2.5 sm:mt-4 sm:space-y-3'>
        {moves.map((slot, idx) => {
          const moveInfo = slot.moveId > 0 ? moveMap.get(slot.moveId) : undefined;
          const isLegacyOriginal =
            slot.moveId > 0 && !allowedIdSet.has(slot.moveId) && originalMoveIds.has(slot.moveId);
          const otherSelectedIds = new Set(
            moves.filter((_, i) => i !== idx).map((m) => m.moveId).filter((id) => id > 0),
          );
          const typeBg = moveInfo ? BgClass[moveInfo.type as keyof typeof BgClass] || 'bg-slate-400' : '';

          return (
            <div
              key={idx}
              className='rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 sm:p-3'
            >
              {/* Top row: Slot number + Type/Category pills on left, reorder/clear buttons on right */}
              <div className='mb-2 flex items-center justify-between gap-2'>
                <div className='flex items-center gap-2'>
                  <span className='inline-flex h-5 w-5 items-center justify-center rounded-full bg-teal-100 text-xs font-bold text-[#115e59] sm:h-6 sm:w-6'>
                    {idx + 1}
                  </span>
                  {moveInfo ? (
                    <>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold text-white shadow-xs ${typeBg}`}
                      >
                        {moveInfo.type}
                      </span>
                      <span className='rounded-md bg-slate-200/80 px-2 py-0.5 text-[11px] font-medium text-slate-700'>
                        {CATEGORY_LABEL[moveInfo.category] ?? moveInfo.category}
                      </span>
                    </>
                  ) : (
                    <span className='text-xs font-medium text-slate-400'>空招式槽</span>
                  )}
                </div>

                <div className='flex items-center gap-1'>
                  <button
                    type='button'
                    disabled={idx === 0}
                    onClick={() => handleSwap(idx, idx - 1)}
                    className='rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 sm:p-1.5'
                    title='上移'
                  >
                    <ArrowUp className='h-3.5 w-3.5 sm:h-4 sm:w-4' />
                  </button>
                  <button
                    type='button'
                    disabled={idx === 3}
                    onClick={() => handleSwap(idx, idx + 1)}
                    className='rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 sm:p-1.5'
                    title='下移'
                  >
                    <ArrowDown className='h-3.5 w-3.5 sm:h-4 sm:w-4' />
                  </button>
                  <button
                    type='button'
                    disabled={slot.moveId === 0 || activeCount <= 1}
                    onClick={() => handleSelectMove(idx, 0)}
                    className='rounded-lg border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-30 sm:p-1.5'
                    title='清除此招式'
                  >
                    <Trash2 className='h-3.5 w-3.5 sm:h-4 sm:w-4' />
                  </button>
                </div>
              </div>

              <select
                value={slot.moveId}
                onChange={(e) => handleSelectMove(idx, Number(e.target.value))}
                className='w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-[#0d9488] focus:outline-none sm:px-3 sm:text-sm'
              >
                <option value={0} disabled={activeCount <= 1 && slot.moveId > 0}>
                  — 無（空招式槽）—
                </option>

                {isLegacyOriginal && (
                  <option value={slot.moveId}>
                    [原持有]{' '}
                    {moveInfo
                      ? `${moveInfo.name.zh} (${moveInfo.name[displayLanguage]})`
                      : `Move #${slot.moveId}`}
                  </option>
                )}

                {allowedLevelMoves.map((m) => {
                  const disabled = otherSelectedIds.has(m.id);
                  return (
                    <option key={m.id} value={m.id} disabled={disabled}>
                      [Lv.{m.level}] {m.name.zh} ({m.name[displayLanguage]})
                      {disabled ? ' [已裝備]' : ''}
                    </option>
                  );
                })}
              </select>

              {moveInfo && (
                <div className='mt-2 flex items-center gap-4 px-0.5 text-[11px] text-slate-600'>
                  <span>
                    PP <strong className='font-mono text-slate-800'>{slot.pp}</strong>
                    {slot.ppUps > 0 && (
                      <span className='ml-1 text-[#0d9488]'>(+{slot.ppUps})</span>
                    )}
                  </span>
                  <span>
                    威力 <strong className='font-mono text-slate-800'>{moveInfo.power ?? '—'}</strong>
                  </span>
                  <span>
                    命中 <strong className='font-mono text-slate-800'>{moveInfo.accuracy ?? '—'}</strong>
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
