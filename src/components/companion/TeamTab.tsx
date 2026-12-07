import React, { useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCompanion, MAX_TEAM_SIZE } from '@/contexts/CompanionContext';
import { usePokemonContext } from '@/contexts/PokemonContext';
import { useLocationData } from '@/hooks/useLocationData';
import { useLanguage } from '@/contexts/LanguageContext';
import type { Pokemon } from '@/types/pokemon';
import { Plus, X, Search, Settings2, Check, Compass, MapPin, ArrowUpToLine } from 'lucide-react';
import { PokemonIconLink } from '@/components/pokemon';
import {
  METHOD_ICONS,
  METHOD_ORDER,
  getEncounterMethodDisplayName,
} from '@/utils/encounterUtils';

interface AggregatedEncounter {
  pid: number;
  name: { zh: string; en: string; ja?: string };
  chance: number;
  frChance: number;
  lgChance: number;
  minLevel: number;
  maxLevel: number;
}

interface EncounterMethodSection {
  method: string;
  name: string;
  icon: string;
  totalChance: number;
  encounters: AggregatedEncounter[];
}

export const TeamTab: React.FC = () => {
  const navigate = useNavigate();
  const {
    team,
    removeFromTeam,
    addToTeam,
    reorderTeam,
    moveToTop,
    isInTeam,
    currentViewingPid,
    selectedLocationId,
    setSelectedLocationId,
  } = useCompanion();

  const { pokemonList } = usePokemonContext();
  const { locationList, loading: loadingLocation } = useLocationData();
  const { displayLanguage } = useLanguage();

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [radarVersion, setRadarVersion] = useState<'all' | 'firered' | 'leafgreen'>('all');

  // Pointer Drag Tracking (Unified for Mobile Touch and Desktop Mouse)
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const dragPointerRef = useRef<{
    index: number;
    startX: number;
    startY: number;
    isDragging: boolean;
    pointerId: number;
  } | null>(null);
  const wasDraggingRef = useRef<boolean>(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>, index: number) => {
    if (!isEditing) return;
    if (e.button !== 0) return; // Only primary button/touch

    dragPointerRef.current = {
      index,
      startX: e.clientX,
      startY: e.clientY,
      isDragging: false,
      pointerId: e.pointerId,
    };
    wasDraggingRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isEditing || !dragPointerRef.current) return;
    const dx = e.clientX - dragPointerRef.current.startX;
    const dy = e.clientY - dragPointerRef.current.startY;

    if (!dragPointerRef.current.isDragging && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
      dragPointerRef.current.isDragging = true;
      wasDraggingRef.current = true;
      setDraggedIndex(dragPointerRef.current.index);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if not supported
      }
    }

    if (dragPointerRef.current.isDragging && gridContainerRef.current) {
      const slots = gridContainerRef.current.querySelectorAll<HTMLElement>('[data-team-index]');
      let foundIndex: number | null = null;
      for (let idx = 0; idx < slots.length; idx++) {
        const rect = slots[idx].getBoundingClientRect();
        if (
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
        ) {
          const teamIdx = Number(slots[idx].getAttribute('data-team-index'));
          if (!isNaN(teamIdx)) {
            foundIndex = teamIdx;
            break;
          }
        }
      }
      if (foundIndex !== null && foundIndex !== dragOverIndex) {
        setDragOverIndex(foundIndex);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isEditing) return;
    if (dragPointerRef.current) {
      if (
        dragPointerRef.current.isDragging &&
        draggedIndex !== null &&
        dragOverIndex !== null &&
        draggedIndex !== dragOverIndex
      ) {
        reorderTeam(draggedIndex, dragOverIndex);
      }
      try {
        if (e.currentTarget.hasPointerCapture(dragPointerRef.current.pointerId)) {
          e.currentTarget.releasePointerCapture(dragPointerRef.current.pointerId);
        }
      } catch {
        // ignore
      }
    }
    dragPointerRef.current = null;
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handlePointerCancel = () => {
    dragPointerRef.current = null;
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2000);
  };

  const pokemonMap = useMemo(() => {
    const map = new Map<number, Pokemon>();
    pokemonList.forEach((p) => map.set(p.pid, p));
    return map;
  }, [pokemonList]);

  // Derived from currentViewingPid in CompanionContext
  const currentViewingPokemon = useMemo(() => {
    if (!currentViewingPid) return null;
    return pokemonMap.get(currentViewingPid) || null;
  }, [pokemonMap, currentViewingPid]);

  const isCurrentInTeam = currentViewingPokemon ? isInTeam(currentViewingPokemon.pid) : false;

  // Radar location
  const currentLocation = useMemo(() => {
    if (!locationList.length) return null;
    if (selectedLocationId) {
      const found = locationList.find((loc) => loc.id === selectedLocationId);
      if (found) return found;
    }
    const route1 = locationList.find((loc) => loc.id === 'route-1');
    return route1 || locationList[0];
  }, [locationList, selectedLocationId]);

  // Group encounters by (Area + Method) if multiple areas exist (e.g. 1F - 草叢/走路, B1F - 草叢/走路)
  const methodSections = useMemo((): EncounterMethodSection[] => {
    if (!currentLocation) return [];

    const hasMultipleAreas = currentLocation.areas.length > 1;
    const sections: EncounterMethodSection[] = [];

    currentLocation.areas.forEach((area, areaIdx) => {
      const areaName = hasMultipleAreas ? area.name.zh || area.name.en || `${areaIdx + 1}F` : '';

      // Group by method within this specific area
      const methodMap = new Map<string, Map<number, AggregatedEncounter>>();

      area.encounters.forEach((enc) => {
        const addFr = enc.version === 'firered' || enc.version === 'both' ? enc.chance : 0;
        const addLg = enc.version === 'leafgreen' || enc.version === 'both' ? enc.chance : 0;
        if (radarVersion === 'firered' && addFr === 0) return;
        if (radarVersion === 'leafgreen' && addLg === 0) return;

        const m = enc.method;
        if (!methodMap.has(m)) {
          methodMap.set(m, new Map<number, AggregatedEncounter>());
        }
        const pidMap = methodMap.get(m)!;
        const existing = pidMap.get(enc.pid);

        if (existing) {
          existing.frChance += addFr;
          existing.lgChance += addLg;
          existing.chance =
            radarVersion === 'firered'
              ? existing.frChance
              : radarVersion === 'leafgreen'
                ? existing.lgChance
                : Math.max(existing.frChance, existing.lgChance);
          existing.minLevel = Math.min(existing.minLevel, enc.minLevel);
          existing.maxLevel = Math.max(existing.maxLevel, enc.maxLevel);
        } else {
          const chance =
            radarVersion === 'firered'
              ? addFr
              : radarVersion === 'leafgreen'
                ? addLg
                : Math.max(addFr, addLg);
          pidMap.set(enc.pid, {
            pid: enc.pid,
            name: enc.name,
            chance,
            frChance: addFr,
            lgChance: addLg,
            minLevel: enc.minLevel,
            maxLevel: enc.maxLevel,
          });
        }
      });

      // Sort methods in this area by game order
      const sortedMethods = Array.from(methodMap.entries()).sort((a, b) => {
        const orderA = METHOD_ORDER[a[0]] ?? 99;
        const orderB = METHOD_ORDER[b[0]] ?? 99;
        return orderA - orderB;
      });

      sortedMethods.forEach(([method, pidMap]) => {
        const encounters = Array.from(pidMap.values()).sort((a, b) => b.chance - a.chance);
        const totalChance = encounters.reduce((sum, e) => sum + e.chance, 0);
        const baseMethodName = getEncounterMethodDisplayName(method, displayLanguage);
        const displayName = hasMultipleAreas ? `${areaName} - ${baseMethodName}` : baseMethodName;
        const methodIcon = METHOD_ICONS[method] || '📍';

        sections.push({
          method: `${areaIdx}-${method}`,
          name: displayName,
          icon: methodIcon,
          totalChance,
          encounters,
        });
      });
    });

    return sections;
  }, [currentLocation, displayLanguage, radarVersion]);

  const totalWildCount = useMemo(() => {
    const pids = new Set<number>();
    methodSections.forEach((sec) => sec.encounters.forEach((e) => pids.add(e.pid)));
    return pids.size;
  }, [methodSections]);

  // Filter search results
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return pokemonList
      .filter((p) => {
        const matchZh = p.name.zh.toLowerCase().includes(q);
        const matchEn = p.name.en.toLowerCase().includes(q);
        const matchPid = p.pid.toString() === q || `#${p.pid}` === q;
        return matchZh || matchEn || matchPid;
      })
      .slice(0, 8);
  }, [pokemonList, searchQuery]);

  const handleSelectPokemon = (p: Pokemon) => {
    const res = addToTeam(p.pid);
    if (!res.success) {
      showToast(res.message || '加入失敗');
    } else {
      setSearchQuery('');
      setIsSearching(false);
      showToast('已成功添加！');
    }
  };

  const handleAddCurrentViewing = () => {
    if (!currentViewingPokemon) return;
    const res = addToTeam(currentViewingPokemon.pid);
    if (!res.success) {
      showToast(res.message || '加入失敗');
    } else {
      showToast('已加入隊伍！');
    }
  };

  const handleRemoveFromTeam = (pid: number) => {
    removeFromTeam(pid);
    showToast('已移出隊伍');
    if (team.length <= 1) {
      setIsEditing(false);
    }
  };

  // Render team slots dynamically: existing members + 1 empty slot (up to MAX_TEAM_SIZE)
  const renderTeamSlots = () => {
    const slots = [];

    // Render existing members
    team.forEach((pid, i) => {
      const pm = pokemonMap.get(pid);
      const isLead = i === 0;
      slots.push(
        <div
          key={`team-${pid}-${i}`}
          data-team-index={i}
          draggable={false}
          onPointerDown={(e) => handlePointerDown(e, i)}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onClick={() => {
            if (wasDraggingRef.current) return;
            if (!isEditing) {
              navigate(`/pokemon/${pid}`);
            }
          }}
          style={
            isEditing
              ? {
                  touchAction: 'none',
                  WebkitTouchCallout: 'none',
                  WebkitUserSelect: 'none',
                }
              : undefined
          }
          className={`group relative aspect-square rounded-[8px] border-2 flex items-center justify-center transition-all select-none ${
            isEditing
              ? 'border-amber-400 bg-amber-50/20 shadow-[1px_1px_0_0_rgba(251,191,36,0.5)] cursor-grab active:cursor-grabbing'
              : 'border-slate-300 hover:border-[#34925e] shadow-[2px_2px_0_0_rgba(203,213,225,1)] hover:shadow-[2px_3px_0_0_rgba(52,146,94,0.35)] hover:-translate-y-0.5 active:translate-y-0 active:shadow-none cursor-pointer'
          } ${dragOverIndex === i && draggedIndex !== i ? 'ring-3 ring-emerald-500 scale-105 z-30 shadow-lg' : ''} ${
            draggedIndex === i ? 'opacity-40 scale-95 ring-2 ring-amber-400' : ''
          }`}
          title={
            isEditing
              ? isLead
                ? `${pm?.name.zh || pid} (首位，可拖曳排序)`
                : `${pm?.name.zh || pid} (可拖曳排序，或點底部置頂)`
              : pm
                ? `${pm.name.zh} #${pm.pid}`
                : undefined
          }
        >
          {/* Inner Pokemon Sprite Box with clipped rounded corners */}
          <div className='w-full h-full rounded-[6px] overflow-hidden flex items-center justify-center pointer-events-none'>
            <PokemonIconLink
              pokemon={pm || { pid, name: { zh: `#${pid}`, en: `#${pid}`, ja: '' } }}
              className='p-0 w-full h-full'
              disableLink
              fillBg
            />
          </div>

          {/* Move to Top Action Button in edit mode (Only on other members, not the first one) */}
          {isEditing && !isLead && (
            <button
              type='button'
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                moveToTop(pid);
              }}
              title='移至首位 (置頂)'
              className='absolute bottom-0 inset-x-0 bg-amber-400 hover:bg-amber-500 active:bg-amber-600 text-slate-900 text-[9px] font-bold py-0.5 flex items-center justify-center gap-0.5 rounded-b-[6px] shadow-xs cursor-pointer z-20 transition-colors'
            >
              <ArrowUpToLine className='w-2.5 h-2.5 stroke-3' />
              <span>置頂</span>
            </button>
          )}

          {/* Edit Delete Button */}
          {isEditing && (
            <button
              type='button'
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                handleRemoveFromTeam(pid);
              }}
              title='移出隊伍'
              className='absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#e05038] hover:bg-rose-700 text-white flex items-center justify-center border-2 border-white shadow-xs cursor-pointer transition-transform hover:scale-110 z-30'
            >
              <X className='w-2.5 h-2.5 stroke-3' />
            </button>
          )}
        </div>
      );
    });

    // Render exactly one empty slot if team is not full
    if (team.length < MAX_TEAM_SIZE) {
      slots.push(
        <div
          key='team-empty-slot'
          onClick={() => {
            if (currentViewingPokemon && !isCurrentInTeam) {
              handleAddCurrentViewing();
            } else {
              setIsSearching(true);
            }
          }}
          className='aspect-square rounded-[8px] border-2 border-dashed border-slate-300 hover:border-[#34925e] bg-white/60 hover:bg-emerald-50/40 flex flex-col items-center justify-center cursor-pointer transition-all shadow-[1px_1px_0_0_rgba(203,213,225,0.6)] group'
          title={
            currentViewingPokemon && !isCurrentInTeam
              ? `點擊將當前【${currentViewingPokemon.name.zh}】填入此位`
              : '點擊搜尋添加'
          }
        >
          <Plus className='w-3.5 h-3.5 text-slate-300 group-hover:text-[#34925e] transition-colors stroke-3' />
        </div>
      );
    }

    return slots;
  };

  return (
    <div className='relative p-2 space-y-3'>
      {/* Toast Notification (Floating absolute to prevent screen jumping / layout shift) */}
      {toastMessage && (
        <div className='absolute top-2 left-1/2 -translate-x-1/2 py-1 px-3 text-[11px] font-sans font-bold bg-[#15181D]/95 text-[#79D58F] rounded-full shadow-xl z-50 pointer-events-none animate-fade-in whitespace-nowrap'>
          {toastMessage}
        </div>
      )}

      {/* Quick Add Button if Currently Viewing a Pokemon */}
      {currentViewingPokemon && (
        <div className='bg-white/95 ring-1 ring-[#15181D]/10 rounded-xl p-2 flex flex-col gap-1.5 shadow-[0_2px_0_rgba(21,24,29,0.1)]'>
          <div className='flex items-center gap-1.5 min-w-0'>
            <div className='w-10 h-10 rounded-lg ring-1 ring-[#15181D]/10 flex items-center justify-center shrink-0 overflow-hidden'>
              <PokemonIconLink
                pokemon={currentViewingPokemon}
                className='p-0 w-full h-full'
                disableLink
                fillBg
              />
            </div>
            <span className='text-xs font-bold text-[#15181D] truncate'>
              {currentViewingPokemon.name.zh}
            </span>
          </div>

          {isCurrentInTeam ? (
            <span className='text-[11px] text-center font-sans font-bold text-[#2E7D32] bg-emerald-50 py-1 rounded-full ring-1 ring-emerald-200'>
              ✓ IN TEAM
            </span>
          ) : (
            <button
              onClick={handleAddCurrentViewing}
              className='w-full py-1.5 px-2 text-[11px] font-sans font-bold bg-[#15181D] hover:bg-slate-800 text-white rounded-full shadow-[0_2px_0_rgba(21,24,29,0.2)] hover:-translate-y-0.5 active:translate-y-0 active:shadow-none flex items-center justify-center gap-1 transition-all cursor-pointer'
            >
              <Plus className='w-3.5 h-3.5 stroke-2.5' /> 加入隊伍
            </button>
          )}
        </div>
      )}

      {/* Mini Search Bar / Trigger */}
      {isSearching ? (
        <div className='bg-white border-2 border-slate-300 rounded-[8px] p-2 space-y-1.5 shadow-[2px_2px_0_0_rgba(203,213,225,1)]'>
          <div className='flex items-center justify-between text-[10px] font-bold text-slate-700'>
            <span>新增至隊伍</span>
            <button onClick={() => setIsSearching(false)} className='text-slate-400 hover:text-slate-600'>
              <X className='w-3.5 h-3.5 stroke-3' />
            </button>
          </div>
          <input
            type='text'
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder='搜尋名字或編號...'
            className='w-full px-2 py-1 text-xs bg-slate-50 border border-slate-300 rounded-[6px] focus:outline-none focus:border-[#34925e]'
          />
          {searchResults.length > 0 && (
            <div className='max-h-36 overflow-y-auto space-y-1 pt-1'>
              {searchResults.map((pm) => (
                <div
                  key={pm.pid}
                  onClick={() => handleSelectPokemon(pm)}
                  className='flex items-center justify-between p-1 hover:bg-slate-100 rounded-[4px] cursor-pointer text-xs'
                >
                  <div className='flex items-center gap-1.5 truncate'>
                    <div className='w-8 h-8 flex items-center justify-center shrink-0 overflow-hidden scale-75 -my-1'>
                      <PokemonIconLink
                        pokemon={pm}
                        className='p-0 w-full h-full'
                        disableLink
                        hideTypeBg
                      />
                    </div>
                    <span className='truncate font-medium text-slate-800'>{pm.name.zh}</span>
                  </div>
                  <Plus className='w-3.5 h-3.5 text-[#34925e] shrink-0 stroke-3' />
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Edit Mode Switch */}
      {/* Edit Mode Switch (Only shown when team has members) */}
      {team.length > 0 && (
        <div className='flex items-center justify-between px-1 pb-1 border-b border-[#15181D]/10'>
          <div className='flex items-center gap-1.5'>
            <span className='text-[11px] font-sans font-bold text-slate-400 tracking-wide'>
              {isEditing ? 'EDITING' : 'READY'}
            </span>
            {isEditing && (
              <span className='text-[9px] text-amber-600 font-sans'>
                (拖曳換位，點置頂到首位)
              </span>
            )}
          </div>
          <button
            onClick={() => setIsEditing(!isEditing)}
            className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-sans font-bold transition-all cursor-pointer ${
              isEditing
                ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-400 shadow-[0_1px_0_rgba(251,191,36,0.6)]'
                : 'bg-white text-slate-600 ring-1 ring-[#15181D]/12 shadow-[0_1px_0_rgba(21,24,29,0.12)] hover:text-[#15181D]'
            }`}
            title={isEditing ? '完成編輯' : '切換為刪除模式'}
          >
            {isEditing ? (
              <>
                <Check className='w-3 h-3 text-emerald-700 stroke-2.5' />
                <span>DONE</span>
              </>
            ) : (
              <>
                <Settings2 className='w-3 h-3 text-slate-500' />
                <span>EDIT</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Section 1: 隊伍清單 (TEAM: 動態空格，上限 MAX_TEAM_SIZE) */}
      <div className='space-y-1.5'>
        <div className='flex items-center justify-between px-0.5'>
          <div className='flex items-center gap-1.5 text-xs font-sans font-extrabold text-[#15181D] uppercase tracking-tight'>
            <span className='w-2 h-2 rounded-full bg-[#469C43]'></span>
            <span>TEAM</span>
            <span className='text-slate-400 font-mono text-[11px] font-semibold'>
              ({team.length}/{MAX_TEAM_SIZE})
            </span>
          </div>
          {!isSearching && team.length < MAX_TEAM_SIZE && (
            <button
              onClick={() => setIsSearching(true)}
              title='搜尋添加'
              className='p-1 rounded-full text-slate-400 hover:text-[#15181D] hover:bg-white transition-colors cursor-pointer'
            >
              <Search className='w-3.5 h-3.5 stroke-2.5' />
            </button>
          )}
        </div>

        {/* Dynamic Slots in 3 Columns */}
        <div ref={gridContainerRef} className='grid grid-cols-3 gap-1.5'>
          {renderTeamSlots()}
        </div>
      </div>

      {/* Section 2: 地圖雷達 (Radar: Location + Grouped by Encounter Method) */}
      <div className='space-y-2 pt-2.5 border-t border-[#15181D]/10'>
        <div className='flex items-center justify-between px-0.5'>
          <div className='flex items-center gap-1.5 text-xs font-sans font-extrabold text-[#15181D] uppercase tracking-tight'>
            <Compass className='w-3.5 h-3.5 text-[#469C43]' />
            <span>RADAR</span>
          </div>
          <span className='text-[11px] font-sans font-semibold text-slate-500'>
            {totalWildCount} 種寶可夢
          </span>
        </div>

        {/* Location Dropdown + Version Filter */}
        <select
          value={currentLocation?.id || ''}
          onChange={(e) => setSelectedLocationId(e.target.value)}
          className='w-full px-3 py-1.5 text-xs font-bold bg-white ring-1 ring-[#15181D]/12 rounded-full shadow-[0_2px_0_rgba(21,24,29,0.1)] text-[#15181D] focus:outline-none focus:ring-2 focus:ring-[#469C43] cursor-pointer truncate'
        >
          {locationList.map((loc) => {
            const locName = loc.name.zh;
            const subName = loc.name[displayLanguage] || loc.name.en;
            return (
              <option key={loc.id} value={loc.id}>
                {loc.region === 'sevii' ? '七島 ' : ''}{locName} ({subName})
              </option>
            );
          })}
        </select>

        {/* Version Filter Pill: ALL / FR / LG */}
        <div className='grid grid-cols-3 gap-1 bg-white/80 p-0.5 rounded-full ring-1 ring-[#15181D]/10'>
          <button
            type='button'
            onClick={() => setRadarVersion('all')}
            className={`py-1 rounded-full text-[10px] font-sans font-bold transition-all cursor-pointer ${
              radarVersion === 'all'
                ? 'bg-[#15181D] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#15181D]'
            }`}
          >
            全部
          </button>
          <button
            type='button'
            onClick={() => setRadarVersion('firered')}
            className={`py-1 rounded-full text-[10px] font-sans font-bold transition-all cursor-pointer ${
              radarVersion === 'firered'
                ? 'bg-[#D63427] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#D63427]'
            }`}
          >
            火紅
          </button>
          <button
            type='button'
            onClick={() => setRadarVersion('leafgreen')}
            className={`py-1 rounded-full text-[10px] font-sans font-bold transition-all cursor-pointer ${
              radarVersion === 'leafgreen'
                ? 'bg-[#469C43] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#469C43]'
            }`}
          >
            葉綠
          </button>
        </div>

        {/* Wild Encounters Grouped by Method (Walk, Surf, Rods, etc.) */}
        {loadingLocation ? (
          <div className='text-center py-4 text-xs font-sans font-bold text-slate-400'>
            LOADING...
          </div>
        ) : !currentLocation || methodSections.length === 0 ? (
          <div className='text-center py-3 border border-dashed border-slate-300 rounded-xl bg-white/80'>
            <MapPin className='w-4 h-4 text-slate-300 mx-auto mb-0.5' />
            <p className='text-[11px] font-sans font-bold text-slate-400'>NO WILD PM</p>
          </div>
        ) : (
          <div className='space-y-2.5'>
            {methodSections.map((section) => (
              <div key={section.method} className='space-y-1'>
                {/* Method Sub-Header */}
                <div className='flex items-center justify-between text-[11px] font-bold text-[#15181D] bg-white/90 px-2.5 py-1 rounded-full ring-1 ring-[#15181D]/8'>
                  <span className='flex items-center gap-1'>
                    <span>{section.icon}</span>
                    <span>{section.name}</span>
                  </span>
                  <span className='font-mono text-[9px] text-slate-400 font-semibold'>
                    {section.encounters.length} 隻
                    {radarVersion !== 'all' ? ` (${section.totalChance}%)` : ''}
                  </span>
                </div>

                {/* Encounters Grid for this Method (3 Columns) */}
                <div className='grid grid-cols-3 gap-1.5'>
                  {section.encounters.map((enc) => {
                    const pm = pokemonMap.get(enc.pid) || { pid: enc.pid, name: enc.name };
                    const isFrOnly = radarVersion === 'all' && enc.frChance > 0 && enc.lgChance === 0;
                    const isLgOnly = radarVersion === 'all' && enc.lgChance > 0 && enc.frChance === 0;
                    const isDiff =
                      radarVersion === 'all' &&
                      enc.frChance > 0 &&
                      enc.lgChance > 0 &&
                      enc.frChance !== enc.lgChance;
                    const chanceTitle = isDiff
                      ? `火紅 ${enc.frChance}% / 葉綠 ${enc.lgChance}%`
                      : isFrOnly
                        ? `火紅限定 ${enc.frChance}%`
                        : isLgOnly
                          ? `葉綠限定 ${enc.lgChance}%`
                          : `${enc.chance}%`;

                    return (
                      <div
                        key={`${section.method}-${enc.pid}`}
                        className='group relative aspect-square rounded-xl bg-white ring-1 ring-[#15181D]/10 hover:ring-[#469C43] flex flex-col items-center justify-center overflow-hidden transition-all shadow-[0_2px_0_rgba(21,24,29,0.1)] hover:shadow-[0_3px_0_rgba(70,156,67,0.25)] hover:-translate-y-0.5 active:translate-y-0 active:shadow-none cursor-pointer'
                        title={`${enc.name.zh} #${enc.pid} (Lv.${enc.minLevel === enc.maxLevel ? enc.minLevel : `${enc.minLevel}-${enc.maxLevel}`}，機率: ${chanceTitle})`}
                      >
                        <PokemonIconLink
                          pokemon={pm}
                          className='p-0 w-full h-full'
                          fillBg
                        />
                        {isFrOnly ? (
                          <span className='absolute bottom-0.5 right-0.5 text-[8px] font-mono font-bold text-white bg-[#D63427] px-1 rounded-full z-20 pointer-events-none'>
                            FR {enc.frChance}%
                          </span>
                        ) : isLgOnly ? (
                          <span className='absolute bottom-0.5 right-0.5 text-[8px] font-mono font-bold text-white bg-[#469C43] px-1 rounded-full z-20 pointer-events-none'>
                            LG {enc.lgChance}%
                          </span>
                        ) : isDiff ? (
                          <span className='absolute bottom-0.5 right-0.5 text-[7.5px] leading-tight font-mono font-bold bg-white/90 px-1 rounded z-20 pointer-events-none flex flex-col items-end'>
                            <span className='text-[#D63427]'>{enc.frChance}%</span>
                            <span className='text-[#469C43]'>{enc.lgChance}%</span>
                          </span>
                        ) : (
                          <span className='absolute bottom-0.5 right-1 text-[8px] font-mono font-bold text-slate-600 group-hover:text-[#469C43] bg-white/85 px-1 rounded-full z-20 pointer-events-none'>
                            {enc.chance}%
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
