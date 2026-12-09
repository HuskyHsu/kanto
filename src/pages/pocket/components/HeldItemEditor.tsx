import { useLanguage } from '@/contexts/LanguageContext';
import { GEN3_ITEMS, getGen3Item, type Gen3Item } from '@/data/gen3/items';
import { Package } from 'lucide-react';
import { useMemo, useState } from 'react';

interface HeldItemEditorProps {
  heldItemId: number;
  originalHeldItemId: number;
  onChange: (itemId: number) => void;
  embedded?: boolean;
}

type ItemTab = 'battle_effect' | 'type_boost' | 'training' | 'stone' | 'tm';

const TRAINING_IDS = new Set([181, 182, 184, 189, 194, 195, 197]);
const TYPE_BOOST_IDS = new Set([
  188, 199, 201, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217,
]);

function getItemTab(item: Gen3Item | undefined): ItemTab {
  if (!item) return 'battle_effect';
  if (item.category === 'stone') return 'stone';
  if (item.category === 'tm') return 'tm';
  if (TRAINING_IDS.has(item.id)) return 'training';
  if (TYPE_BOOST_IDS.has(item.id)) return 'type_boost';
  return 'battle_effect';
}

const CATEGORIES: { key: ItemTab; label: string }[] = [
  { key: 'battle_effect', label: '對戰效果' },
  { key: 'type_boost', label: '屬性強化' },
  { key: 'training', label: '培育道具' },
  { key: 'stone', label: '進化石' },
  { key: 'tm', label: '招式學習器' },
];

export function HeldItemEditor({
  heldItemId,
  originalHeldItemId,
  onChange,
  embedded = false,
}: HeldItemEditorProps) {
  const { displayLanguage } = useLanguage();
  const currentItem = getGen3Item(heldItemId);

  const [category, setCategory] = useState<ItemTab>(() => getItemTab(currentItem));

  const isUnlistedOriginal = heldItemId === originalHeldItemId && !currentItem;

  const filteredItems = useMemo(() => {
    return GEN3_ITEMS.filter((item) => {
      if (item.id === 0) return true;
      if (category === 'stone' || category === 'tm') return item.category === category;
      if (item.category !== 'battle') return false;
      if (category === 'training') return TRAINING_IDS.has(item.id);
      if (category === 'type_boost') return TYPE_BOOST_IDS.has(item.id);
      return !TRAINING_IDS.has(item.id) && !TYPE_BOOST_IDS.has(item.id);
    });
  }, [category]);

  return (
    <div
      className={
        embedded
          ? ''
          : 'rounded-2xl border border-teal-200/80 bg-white/90 p-4 shadow-sm sm:p-5'
      }
    >
      <div className='flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <h3 className='text-base font-bold text-[#115e59]'>攜帶道具調整（Held Item）</h3>
          <p className='text-xs text-slate-500'>依分類篩選並從選單選擇第三世代合法道具</p>
        </div>
        <div className='inline-flex w-fit items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-[#115e59]'>
          <Package className='h-3.5 w-3.5 shrink-0' />
          <span>
            目前：
            {currentItem
              ? currentItem.id === 0
                ? currentItem.name.zh
                : `${currentItem.name.zh} (${currentItem.name[displayLanguage]})`
              : `道具 ID #${heldItemId}`}
          </span>
        </div>
      </div>

      <div className='mt-3 flex flex-wrap gap-1.5'>
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            type='button'
            onClick={() => setCategory(c.key)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
              category === c.key
                ? 'bg-[#0d9488] text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className='mt-3'>
        <select
          value={heldItemId}
          onChange={(e) => onChange(Number(e.target.value))}
          className='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#0d9488] focus:outline-none'
        >
          {isUnlistedOriginal && (
            <option value={originalHeldItemId}>
              [原持有道具] ID #{originalHeldItemId}
            </option>
          )}
          {currentItem &&
            currentItem.id !== 0 &&
            getItemTab(currentItem) !== category && (
              <option value={currentItem.id}>
                [目前持有] {currentItem.name.zh} ({currentItem.name[displayLanguage]}) [ID: {currentItem.id}]
              </option>
            )}
          {filteredItems.map((item) => (
            <option key={item.id} value={item.id}>
              {item.id === 0
                ? item.name.zh
                : `${item.name.zh} (${item.name[displayLanguage]}) [ID: ${item.id}]`}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
