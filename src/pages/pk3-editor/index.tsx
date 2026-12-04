import PageViewToggle from '@/components/PageViewToggle';
import { useMoveContext } from '@/contexts/MoveContext';
import { usePokemonContext } from '@/contexts/PokemonContext';
import { validatePk3Edits } from '@/lib/pk3/legality';
import { parsePk3, Pk3ParseError } from '@/lib/pk3/parser';
import { serializePk3 } from '@/lib/pk3/serializer';
import { fetchPokemonDetail } from '@/services/pokemonService';
import type { Pk3Document, Pk3EditableData } from '@/types/pk3';
import type { DetailedPokemon } from '@/types/pokemon';
import { AlertTriangle, CheckCircle2, Download, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { EvEditor } from './components/EvEditor';
import { HeldItemEditor } from './components/HeldItemEditor';
import { MoveEditor } from './components/MoveEditor';
import { Pk3Dropzone } from './components/Pk3Dropzone';
import { Pk3SummaryCard } from './components/Pk3SummaryCard';

export default function Pk3EditorPage() {
  const { pokemonList } = usePokemonContext();
  const { moveList } = useMoveContext();

  const [doc, setDoc] = useState<Pk3Document | null>(null);
  const [edited, setEdited] = useState<Pk3EditableData | null>(null);
  const [pokemonDetail, setPokemonDetail] = useState<DetailedPokemon | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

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

  const handleFileSelected = async (file: File) => {
    setParseError(null);
    setExportNotice(null);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parsePk3(buffer);
      setDoc(parsed);
      setEdited(structuredClone(parsed.editable));
    } catch (err) {
      setDoc(null);
      setEdited(null);
      setParseError(
        err instanceof Pk3ParseError
          ? err.message
          : '讀取 .pk3 檔案時發生未預期的錯誤。',
      );
    }
  };

  const validation = useMemo(() => {
    if (!doc || !edited) return null;
    return validatePk3Edits(doc, edited, pokemonDetail);
  }, [doc, edited, pokemonDetail]);

  const handleResetEdits = () => {
    if (!doc) return;
    setEdited(structuredClone(doc.editable));
    setExportNotice(null);
  };

  const handleResetFile = () => {
    setDoc(null);
    setEdited(null);
    setPokemonDetail(null);
    setParseError(null);
    setExportNotice(null);
  };

  const handleExport = () => {
    if (!doc || !edited || !validation?.valid) return;

    const outBytes = serializePk3(doc, edited);
    // Double-check round-trip parse before downloading to guarantee non-Bad-Egg integrity
    const verified = parsePk3(outBytes);
    if (verified.readOnly.checksum !== verified.readOnly.computedChecksum || verified.readOnly.isBadEgg) {
      setParseError('匯出自我驗證失敗，已中止下載以保護檔案。');
      return;
    }

    const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const namePart = pokemonBase?.name.en ?? `Pokemon_${doc.readOnly.nationalId}`;
    a.href = url;
    a.download = `${String(doc.readOnly.nationalId).padStart(3, '0')}_${namePart}_Lv${doc.readOnly.level}_edited.pk3`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    setExportNotice(
      `已匯出 80-byte .pk3（Checksum: 0x${verified.readOnly.checksum.toString(16).toUpperCase().padStart(4, '0')}），通過自我驗證。`,
    );
  };

  return (
    <div className='mx-auto max-w-4xl space-y-4 pt-12 pb-6 sm:space-y-6 sm:py-4'>
      <PageViewToggle />

      <div className='rounded-2xl border border-teal-200/80 bg-white/90 p-4 shadow-sm sm:p-5'>
        <h1 className='text-lg font-bold text-[#115e59] sm:text-xl'>第三世代 .pk3 微調工具</h1>
        <p className='mt-0.5 text-xs text-slate-500 sm:text-sm'>
          微調努力值、升級招式與攜帶道具
        </p>
      </div>

      {!doc || !edited ? (
        <Pk3Dropzone onFileSelected={handleFileSelected} error={parseError} />
      ) : (
        <div className='space-y-6'>
          <Pk3SummaryCard
            doc={doc}
            pokemonBase={pokemonBase}
            pokemonDetail={pokemonDetail}
            onResetFile={handleResetFile}
          />

          <EvEditor evs={edited.evs} onChange={(evs) => setEdited({ ...edited, evs })} />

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
              onChange={(moves) => setEdited({ ...edited, moves })}
            />
          )}

          <HeldItemEditor
            heldItemId={edited.heldItemId}
            originalHeldItemId={doc.editable.heldItemId}
            onChange={(heldItemId) => setEdited({ ...edited, heldItemId })}
          />

          {/* Validation & Export Bar */}
          <div className='rounded-2xl border border-teal-200/80 bg-white/95 p-5 shadow-sm space-y-4'>
            {validation && validation.errors.length > 0 && (
              <div className='rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 space-y-1'>
                <div className='flex items-center gap-2 font-semibold'>
                  <AlertTriangle className='h-4 w-4 text-red-600' />
                  尚有未通過合法性檢查的項目：
                </div>
                <ul className='list-disc pl-5 text-xs space-y-0.5'>
                  {validation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {validation && validation.warnings.length > 0 && (
              <div className='rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800 space-y-1'>
                {validation.warnings.map((w, i) => (
                  <p key={i}>• {w}</p>
                ))}
              </div>
            )}

            {exportNotice && (
              <div className='flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800'>
                <CheckCircle2 className='h-4 w-4 shrink-0 text-emerald-600' />
                <span>{exportNotice}</span>
              </div>
            )}

            <div className='grid grid-cols-2 gap-2.5 sm:flex sm:items-center sm:justify-end sm:gap-3'>
              <button
                type='button'
                onClick={handleResetEdits}
                className='inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:px-4 sm:text-sm'
              >
                <RotateCcw className='h-4 w-4 shrink-0' />
                還原數值
              </button>

              <button
                type='button'
                disabled={!validation?.valid || detailLoading}
                onClick={handleExport}
                className='inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0d9488] px-3 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#115e59] disabled:cursor-not-allowed disabled:opacity-40 sm:px-5 sm:text-sm'
              >
                <Download className='h-4 w-4 shrink-0' />
                驗證並匯出 .pk3
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
