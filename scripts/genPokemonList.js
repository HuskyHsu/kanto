import { promises as fs } from 'fs';
import { categoryMap, MAX_PID, TMMap, VERSION_GROUP } from './settings.js';

/**
 * Generic fetch with file-based caching
 */
const fetchWithCache = async (url, cachePath) => {
  try {
    const cachedData = await fs.readFile(cachePath, 'utf-8');
    return JSON.parse(cachedData);
  } catch (e) {
    // Cache miss or read error
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.statusText}`);
  }
  const data = await response.json();

  const dir = cachePath.substring(0, cachePath.lastIndexOf('/'));
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(cachePath, JSON.stringify(data, null, 2));

  return data;
};

const getPokemonData = (pid) => {
  return fetchWithCache(
    `https://pokeapi.co/api/v2/pokemon/${pid}`,
    `scripts/cache/pokemon/${pid}.json`,
  );
};

const getPokemonSpeciesData = (pid) => {
  return fetchWithCache(
    `https://pokeapi.co/api/v2/pokemon-species/${pid}`,
    `scripts/cache/species/${pid}.json`,
  );
};

const moveCache = new Map();
const allMovesData = new Map();

/**
 * Fetch and format move data
 */
const getMoveData = async (mid) => {
  if (moveCache.has(mid)) {
    return moveCache.get(mid);
  }

  const rawData = await fetchWithCache(
    `https://pokeapi.co/api/v2/move/${mid}`,
    `scripts/cache/move/${mid}.json`,
  );

  const cleanFlavorText = (text) => {
    if (!text) return '';
    return text.replace(/\xad\s*/g, '-').replace(/[\n\f]+/g, ' ').replace(/\s+/g, ' ').trim();
  };

  const frlgEntry = rawData.flavor_text_entries?.find(
    (e) => e.version_group?.name === 'firered-leafgreen' && e.language?.name === 'en',
  );
  const fallbackEnEntry = rawData.flavor_text_entries?.find((e) => e.language?.name === 'en');
  const zhEntry =
    rawData.flavor_text_entries?.find((e) => e.language?.name === 'zh-hant') ||
    rawData.flavor_text_entries?.find((e) => e.language?.name === 'zh-hans');
  const jaEntry =
    rawData.flavor_text_entries?.find((e) => e.language?.name === 'ja') ||
    rawData.flavor_text_entries?.find((e) => e.language?.name === 'ja-hrkt');

  const description = {
    zh: cleanFlavorText(zhEntry?.flavor_text),
    en: cleanFlavorText(frlgEntry?.flavor_text || fallbackEnEntry?.flavor_text),
    ja: cleanFlavorText(jaEntry?.flavor_text),
  };

  const formattedMove = {
    id: rawData.id,
    type: [186, 204, 236].includes(rawData.id)
      ? 'Normal'
      : rawData.type.name.charAt(0).toUpperCase() + rawData.type.name.slice(1),
    category: rawData.damage_class.name === 'status' ? 'Status' : categoryMap[rawData.type.name],
    power: rawData.id === 91 ? 60 : rawData.power,
    accuracy: rawData.accuracy,
    pp: rawData.pp,
    name: {
      ja: rawData.names.find((n) => n.language.name === 'ja')?.name || rawData.name,
      en: rawData.names.find((n) => n.language.name === 'en')?.name || rawData.name,
      zh:
        rawData.names.find((n) => n.language.name === 'zh-hant')?.name ||
        rawData.names.find((n) => n.language.name === 'en')?.name ||
        rawData.name,
    },
    description,
  };

  moveCache.set(mid, formattedMove);

  // Initialize reverse index data for the move
  if (!allMovesData.has(mid)) {
    allMovesData.set(mid, {
      ...formattedMove,
      learnedBy: {
        levelUp: [],
        machine: [],
        egg: [],
        tutor: [],
      },
    });
  }

  return formattedMove;
};

const abilityCache = new Map();

/**
 * Fetch and format ability data
 */
const getAbilityData = async (aid) => {
  if (abilityCache.has(aid)) {
    return abilityCache.get(aid);
  }

  const rawData = await fetchWithCache(
    `https://pokeapi.co/api/v2/ability/${aid}`,
    `scripts/cache/ability/${aid}.json`,
  );

  const formattedAbility = {
    id: rawData.id,
    name: {
      ja: rawData.names.find((n) => n.language.name === 'ja')?.name || rawData.name,
      en: rawData.names.find((n) => n.language.name === 'en')?.name || rawData.name,
      zh:
        rawData.name === 'wind-rider'
          ? '乘風'
          : rawData.names.find((n) => n.language.name === 'zh-hant')?.name ||
            rawData.names.find((n) => n.language.name === 'en')?.name ||
            rawData.name,
    },
  };

  abilityCache.set(aid, formattedAbility);
  return formattedAbility;
};

const eggGroupCache = new Map();

/**
 * Fetch and format egg group data
 */
const getEggGroupData = async (url) => {
  const id = url.split('/').filter(Boolean).at(-1);
  if (eggGroupCache.has(id)) {
    return eggGroupCache.get(id);
  }

  const rawData = await fetchWithCache(url, `scripts/cache/egg-group/${id}.json`);

  const zhName = rawData.names.find((n) => n.language.name === 'zh-hant')?.name || rawData.name;

  eggGroupCache.set(id, zhName);
  return zhName;
};

const itemCache = new Map();

const getItemName = async (url) => {
  const id = url.split('/').filter(Boolean).at(-1);
  if (itemCache.has(id)) {
    return itemCache.get(id);
  }
  const rawData = await fetchWithCache(url, `scripts/cache/item/${id}.json`);
  const names = {
    zh: rawData.names.find((n) => n.language.name === 'zh-hant')?.name || rawData.name,
    en: rawData.names.find((n) => n.language.name === 'en')?.name || rawData.name,
    ja: rawData.names.find((n) => n.language.name === 'ja')?.name || rawData.name,
  };
  itemCache.set(id, names);
  return names;
};

const locationCache = new Map();

const getLocationName = async (url) => {
  const id = url.split('/').filter(Boolean).at(-1);
  if (locationCache.has(id)) {
    return locationCache.get(id);
  }
  const rawData = await fetchWithCache(url, `scripts/cache/location/${id}.json`);
  const zhName = rawData.names?.find((n) => n.language.name === 'zh-hant')?.name || rawData.name;
  locationCache.set(id, zhName);
  return zhName;
};

const processMoves = async (rawMoves) => {
  const versionMoves = rawMoves
    .filter((move) =>
      move.version_group_details.some((detail) => detail.version_group.name === VERSION_GROUP),
    )
    .map((move) => {
      const details = move.version_group_details.find(
        (d) => d.version_group.name === VERSION_GROUP,
      );
      return {
        moveId: parseInt(move.move.url.split('/').at(-2)),
        method: details.move_learn_method.name,
        level: details.level_learned_at,
      };
    })
    .filter((move) => !(move.method === 'machine' && move.moveId === 291))
    .sort((a, b) => a.level - b.level);

  const movePromises = versionMoves.map(async (move) => {
    const moveData = await getMoveData(move.moveId);
    return {
      ...moveData,
      level: move.level,
      method: move.method,
    };
  });

  const parsedMoves = await Promise.all(movePromises);

  const moveMap = {
    levelUpMoves: [],
    TMMoves: [],
    HTMMoves: [],
    eggMoves: [],
    tutorMoves: [],
  };
  parsedMoves.forEach((move) => {
    const { level, method, ...rest } = move;
    const tmMark = TMMap[rest.name.zh];

    if (method === 'level-up') {
      moveMap.levelUpMoves.push({ ...rest, level });
    } else if (method === 'machine') {
      const isHM = tmMark?.startsWith('秘傳');
      const target = isHM ? moveMap.HTMMoves : moveMap.TMMoves;
      target.push({ tm: tmMark, ...rest });
    } else if (method === 'egg') {
      moveMap.eggMoves.push(rest);
    } else if (method === 'tutor') {
      moveMap.tutorMoves.push(rest);
    }
  });

  // Sorting
  moveMap.TMMoves.sort((a, b) => {
    const aNum = parseInt(a.tm) || 0;
    const bNum = parseInt(b.tm) || 0;
    return aNum - bNum;
  });
  moveMap.HTMMoves.sort((a, b) => {
    const aNum = parseInt(a.tm?.replace('秘傳', '') || '0');
    const bNum = parseInt(b.tm?.replace('秘傳0', '') || '0');
    return aNum - bNum;
  });

  return moveMap;
};

const processAbilities = async (rawAbilities) => {
  const abilityPromises = rawAbilities
    .filter((a) => !a.is_hidden)
    .map((a) => {
      const aid = parseInt(a.ability.url.split('/').at(-2));
      return getAbilityData(aid);
    });

  const abilities = await Promise.all(abilityPromises);
  return abilities.map((a) => a.name);
};

const processStats = (rawStats) => {
  return rawStats.reduce(
    (acc, stat) => {
      acc.ev.push(stat.effort);
      acc.base.push(stat.base_stat);
      return acc;
    },
    { ev: [], base: [] },
  );
};

const processTypes = (pid, rawTypes) => {
  const types = rawTypes.map((t) => t.type.name.charAt(0).toUpperCase() + t.type.name.slice(1));

  // Gen 3 manual corrections (Fairy type didn't exist)
  if ([35, 36, 173].includes(pid)) return ['Normal']; // Clefairy, Clefable, Cleffa
  if ([39, 40, 174].includes(pid)) return ['Normal']; // Jigglypuff, Wigglytuff, Igglybuff
  if (pid === 122) return ['Psychic']; // Mr. Mime
  if (pid === 175) return ['Normal']; // Togepi
  if (pid === 176) return ['Normal', 'Flying']; // Togetic
  if ([183, 184].includes(pid)) return ['Water']; // Marill, Azumarill
  if (pid === 298) return ['Normal']; // Azurill
  if ([209, 210].includes(pid)) return ['Normal']; // Snubbull, Granbull
  if ([280, 281, 282].includes(pid)) return ['Psychic']; // Ralts, Kirlia, Gardevoir
  if (pid === 303) return ['Steel']; // Mawile

  return types;
};

const processSpecies = async (speciesData) => {
  const eggGroupPromises = speciesData.egg_groups.map(async (g) => {
    return await getEggGroupData(g.url);
  });
  const eggGroups = await Promise.all(eggGroupPromises);

  const pokemonNames = {
    zh: speciesData.names.find((n) => n.language.name === 'zh-hant')?.name || '',
    ja: speciesData.names.find((n) => n.language.name === 'ja')?.name || '',
    en: speciesData.names.find((n) => n.language.name === 'en')?.name || '',
  };

  const genderRate = speciesData.gender_rate;

  return { eggGroups, name: pokemonNames, genderRate };
};

const getEvolutionChainData = (url) => {
  const chainId = url.split('/').at(-2);
  return fetchWithCache(url, `scripts/cache/evolution-chain/${chainId}.json`);
};

const buildEvolutionTree = async (node) => {
  const pid = parseInt(node.species.url.split('/').at(-2));

  const speciesData = await getPokemonSpeciesData(pid);
  const pokemonData = await getPokemonData(pid);

  const speciesProcessed = await processSpecies(speciesData);
  const types = processTypes(pid, pokemonData.types);

  const result = {
    pid: pid,
    type: types,
    name: speciesProcessed.name,
  };

  if (node.evolves_to && node.evolves_to.length > 0) {
    const validEvolutions = node.evolves_to.filter((evo) => {
      const evoPid = parseInt(evo.species.url.split('/').at(-2));
      return evoPid <= MAX_PID;
    });

    if (validEvolutions.length > 0) {
      result.to = await Promise.all(
        validEvolutions.map(async (evo) => {
          const childNode = await buildEvolutionTree(evo);

          const details = evo.evolution_details[0];
          if (details) {
            if (details.min_level) {
              childNode.level = details.min_level;
            }
            if (details.trigger) {
              const rawMethod = details.trigger.name;
              const map = {
                'level-up': 'LevelUp',
                'use-item': 'UseItem',
                trade: 'Trade',
                shed: 'Shed',
              };
              childNode.method = map[rawMethod] || rawMethod;
            }
            const conditions = [];

            if (details.trigger?.name === 'shed') {
              conditions.push('包包中有精靈球，且同行寶可夢中有空位');
            }

            if (details.item) {
              const itemNames = await getItemName(details.item.url);
              conditions.push({
                type: 'item',
                trigger: details.trigger?.name || 'use-item',
                item: itemNames,
              });
            }
            if (details.held_item) {
              const itemNames = await getItemName(details.held_item.url);
              conditions.push({
                type: 'item',
                trigger: 'held-item',
                item: itemNames,
              });
            }
            if (details.time_of_day) {
              const timeMap = { day: '白天', night: '夜晚', dusk: '黃昏' };
              conditions.push(`於${timeMap[details.time_of_day] || details.time_of_day}`);
            }
            if (details.min_happiness) {
              conditions.push(`親密度 ${details.min_happiness} 以上`);
            }
            if (details.min_beauty) {
              conditions.push(`美麗度 ${details.min_beauty} 以上`);
            }
            if (details.known_move) {
              const moveId = details.known_move.url.split('/').filter(Boolean).at(-1);
              const moveData = await getMoveData(moveId);
              conditions.push(`學會 ${moveData.name.zh}`);
            }
            if (details.location) {
              const locName = await getLocationName(details.location.url);
              conditions.push(`在 ${locName}`);
            }
            if (
              details.relative_physical_stats !== null &&
              details.relative_physical_stats !== undefined
            ) {
              const statsMap = {
                1: '攻擊 > 防禦',
                [-1]: '攻擊 < 防禦',
                0: '攻擊 = 防禦',
              };
              conditions.push(statsMap[details.relative_physical_stats]);
            }

            if (conditions.length > 0) {
              childNode.condition = conditions;
            }
          }
          return childNode;
        }),
      );
    }
  }

  return result;
};

const processPokemon = async (pid) => {
  console.log(`Processing Pokemon ID: ${pid}...`);
  const data = await getPokemonData(pid);
  const speciesData = await getPokemonSpeciesData(pid);

  const moveMap = await processMoves(data.moves);
  const abilities = await processAbilities(data.abilities);
  const stats = processStats(data.stats);
  const types = processTypes(pid, data.types);
  const species = await processSpecies(speciesData);

  const findValidEvolutionRoot = (node) => {
    const pid = parseInt(node.species.url.split('/').at(-2));
    if (pid <= MAX_PID) {
      return node;
    }
    // If root > 386 (like Mime Jr. 439), search children
    if (node.evolves_to && node.evolves_to.length > 0) {
      for (const evo of node.evolves_to) {
        const validNode = findValidEvolutionRoot(evo);
        if (validNode) return validNode;
      }
    }
    return null;
  };

  let evolutionInfo = null;
  let isLatest = true;

  const checkIsLatest = (node, targetPid) => {
    if (node.pid === targetPid) {
      return !(node.to && node.to.length > 0);
    }
    if (node.to && node.to.length > 0) {
      for (const child of node.to) {
        const result = checkIsLatest(child, targetPid);
        if (result !== null) return result;
      }
    }
    return null;
  };

  if (speciesData.evolution_chain?.url) {
    const chainData = await getEvolutionChainData(speciesData.evolution_chain.url);
    const validRoot = findValidEvolutionRoot(chainData.chain);
    if (validRoot) {
      const tree = await buildEvolutionTree(validRoot);
      if (tree.to && tree.to.length > 0) {
        evolutionInfo = tree;
      }

      const latestResult = checkIsLatest(tree, pid);
      if (latestResult !== null) {
        isLatest = latestResult;
      }
    }
  }

  const heldItems = [];
  for (const h of pokemonData.held_items || []) {
    const fr = h.version_details.find((v) => v.version.name === 'firered');
    const lg = h.version_details.find((v) => v.version.name === 'leafgreen');
    const detail = fr || lg;
    if (!detail) continue;

    const itemId = Number(h.item.url.split('/').filter(Boolean).at(-1));
    const itemNames = await getItemName(h.item.url);
    heldItems.push({
      id: itemId,
      name: itemNames,
      rarity: detail.rarity,
    });
  }
  heldItems.sort((a, b) => b.rarity - a.rarity || a.id - b.id);

  const pm = {
    pid,
    name: species.name,
    types,
    eggGroups: species.eggGroups,
    abilities,
    base: stats.base,
    ev: stats.ev,
    latest: isLatest,
    genderRate: species.genderRate,
    ...(heldItems.length > 0 ? { heldItems } : {}),
    evolution: evolutionInfo,
    ...moveMap,
  };

  return pm;
};

const main = async () => {
  const pids = Array.from({ length: 386 }, (_, i) => i + 1);
  const pmMap = new Map();

  for (const pid of pids) {
    try {
      const pm = await processPokemon(pid);
      if (pm) {
        pmMap.set(pid, pm);
      }
    } catch (error) {
      console.error(`Error processing Pokemon ${pid}:`, error.stack);
    }
  }

  const getAllPidsInTree = (node) => {
    let pids = [node.pid];
    if (node.to) {
      for (const child of node.to) {
        pids = pids.concat(getAllPidsInTree(child));
      }
    }
    return pids;
  };

  // Snapshot native level-up moves for each pokemon before inheritance
  const nativeLevelUpMovesMap = new Map();
  for (const [pid, pm] of pmMap.entries()) {
    nativeLevelUpMovesMap.set(pid, (pm.levelUpMoves || []).map((m) => ({ ...m })));
  }

  const processedChains = new Set();
  for (const pm of pmMap.values()) {
    if (!pm.evolution) continue;

    const rootPid = pm.evolution.pid;
    if (processedChains.has(rootPid)) continue;
    processedChains.add(rootPid);

    // 1. Collect and distribute all egg moves to all family members
    const familyPids = getAllPidsInTree(pm.evolution);
    const validFamilyPids = familyPids.filter((fPid) => pmMap.has(fPid));

    const allEggMovesMap = new Map();
    for (const fPid of validFamilyPids) {
      const fPm = pmMap.get(fPid);
      if (fPm && fPm.eggMoves && fPm.eggMoves.length > 0) {
        for (const move of fPm.eggMoves) {
          allEggMovesMap.set(move.id, move);
        }
      }
    }

    const allEggMoves = Array.from(allEggMovesMap.values()).sort((a, b) => a.id - b.id);
    for (const fPid of validFamilyPids) {
      const fPm = pmMap.get(fPid);
      fPm.eggMoves = allEggMoves;
    }

    // 2. Propagate levelUpMoves, TMMoves, HTMMoves, tutorMoves down the evolution tree
    const propagateMovesDown = (node, ancestors = []) => {
      const currentPm = pmMap.get(node.pid);
      if (currentPm) {
        if (ancestors.length > 0) {
          // 2a. Match preEvoLevels for currentPm's native levelUpMoves
          for (const move of currentPm.levelUpMoves) {
            const preEvoLevels = [];
            for (const anc of ancestors) {
              const ancNative = nativeLevelUpMovesMap.get(anc.pid) || [];
              const found = ancNative.find((am) => am.id === move.id);
              if (found) {
                preEvoLevels.push({
                  pid: anc.pid,
                  name: anc.name,
                  level: found.level,
                });
              }
            }
            if (preEvoLevels.length > 0) {
              move.preEvoLevels = preEvoLevels;
            }
          }

          // 2b. Collect moves only learned by ancestors
          const currentMoveIds = new Set(currentPm.levelUpMoves.map((m) => m.id));
          const ancestorOnlyMoves = new Map();

          for (const anc of ancestors) {
            const ancNative = nativeLevelUpMovesMap.get(anc.pid) || [];
            for (const am of ancNative) {
              if (!currentMoveIds.has(am.id)) {
                if (!ancestorOnlyMoves.has(am.id)) {
                  ancestorOnlyMoves.set(am.id, {
                    template: am,
                    preEvoLevels: [],
                    lastLearnedLevel: am.level,
                    lastLearnedPm: anc,
                  });
                }
                const record = ancestorOnlyMoves.get(am.id);
                record.preEvoLevels.push({
                  pid: anc.pid,
                  name: anc.name,
                  level: am.level,
                });
                record.lastLearnedLevel = am.level;
                record.lastLearnedPm = anc;
              }
            }
          }

          for (const [, info] of ancestorOnlyMoves.entries()) {
            const levelVal = info.lastLearnedLevel > 0 ? -info.lastLearnedLevel : info.lastLearnedLevel;
            currentPm.levelUpMoves.push({
              ...info.template,
              level: levelVal,
              isPreEvo: true,
              preEvoName: info.lastLearnedPm.name,
              preEvoLevels: info.preEvoLevels,
            });
          }

          currentPm.levelUpMoves.sort((a, b) => Math.abs(a.level) - Math.abs(b.level));

          // 2c. Inherit TMMoves, HTMMoves, tutorMoves across ancestors
          const inheritOtherMoves = (field, sortFn) => {
            const existingIds = new Set(currentPm[field].map((m) => m.id));
            for (const anc of ancestors) {
              const ancMoves = anc[field] || [];
              for (const m of ancMoves) {
                if (!existingIds.has(m.id)) {
                  existingIds.add(m.id);
                  currentPm[field].push({
                    ...m,
                    isPreEvo: true,
                    preEvoName: m.preEvoName || anc.name,
                  });
                }
              }
            }
            if (sortFn) {
              currentPm[field].sort(sortFn);
            }
          };

          inheritOtherMoves('TMMoves', (a, b) => (parseInt(a.tm) || 0) - (parseInt(b.tm) || 0));
          inheritOtherMoves('HTMMoves', (a, b) => {
            const aNum = parseInt(a.tm?.replace('秘傳', '')) || 0;
            const bNum = parseInt(b.tm?.replace('秘傳0', '')) || 0;
            return aNum - bNum;
          });
          inheritOtherMoves('tutorMoves');
        }

        if (node.to) {
          const nextAncestors = [...ancestors, currentPm];
          for (const child of node.to) {
            propagateMovesDown(child, nextAncestors);
          }
        }
      }
    };

    propagateMovesDown(pm.evolution, []);
  }

  const basicInfoList = [];
  const pmOutDir = 'public/data/pm';
  await fs.mkdir(pmOutDir, { recursive: true });

  for (const pm of pmMap.values()) {
    await fs.writeFile(`${pmOutDir}/${pm.pid}.json`, JSON.stringify(pm));
    console.log(`Saved ${pmOutDir}/${pm.pid}.json`);

    const basicPmInfo = {
      pid: pm.pid,
      type: pm.types,
      name: pm.name,
    };

    // Helper to add distinct pokemon to move's learnedBy array
    const addToMoveIndex = (moveList, method) => {
      if (!moveList) return;
      moveList.forEach((move) => {
        const moveData = allMovesData.get(move.id);
        if (moveData) {
          const isExist = moveData.learnedBy[method].find((p) => p.pid === basicPmInfo.pid);
          if (!isExist && !move.isPreEvo) {
            // Exclude inherit moves to avoid duplication across evo tree
            const insertData = { ...basicPmInfo };
            if (method === 'levelUp' && move.level !== undefined) {
              insertData.level = move.level;
            }
            moveData.learnedBy[method].push(insertData);
          }
        }
      });
    };

    addToMoveIndex(pm.levelUpMoves, 'levelUp');
    addToMoveIndex(pm.TMMoves, 'machine');
    addToMoveIndex(pm.HTMMoves, 'machine');
    addToMoveIndex(pm.eggMoves, 'egg');
    addToMoveIndex(pm.tutorMoves, 'tutor');

    basicInfoList.push({
      pid: pm.pid,
      name: pm.name,
      types: pm.types,
      eggGroups: pm.eggGroups,
      abilities: pm.abilities,
      ev: pm.ev,
      latest: pm.latest,
    });
  }

  const outDir = 'public/data';
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(`${outDir}/pokemonList.json`, JSON.stringify(basicInfoList));
  console.log(`Saved ${outDir}/pokemonList.json`);

  const basicMoveList = Array.from(allMovesData.values()).map(move => {
    let tmMark;
    if (TMMap && move.name && move.name.zh) {
      tmMark = TMMap[move.name.zh];
    }
    return {
      id: move.id,
      name: move.name,
      type: move.type,
      category: move.category,
      power: move.power,
      accuracy: move.accuracy,
      pp: move.pp,
      description: move.description,
      ...(tmMark ? { tm: tmMark } : {})
    };
  }).sort((a, b) => a.id - b.id);
  await fs.writeFile(`${outDir}/moveList.json`, JSON.stringify(basicMoveList));
  console.log(`Saved ${outDir}/moveList.json`);

  const moveOutDir = 'public/data/move';
  await fs.mkdir(moveOutDir, { recursive: true });
  for (const move of allMovesData.values()) {
    // Sort learnedBy arrays by pid
    move.learnedBy.levelUp.sort((a, b) => a.pid - b.pid);
    move.learnedBy.machine.sort((a, b) => a.pid - b.pid);
    move.learnedBy.egg.sort((a, b) => a.pid - b.pid);
    move.learnedBy.tutor.sort((a, b) => a.pid - b.pid);

    await fs.writeFile(`${moveOutDir}/${move.id}.json`, JSON.stringify(move));
    console.log(`Saved ${moveOutDir}/${move.id}.json`);
  }
};

main();
