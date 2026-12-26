import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Plus,
  Search,
  Square as SquareIcon,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { UseCameraStreamReturn } from '../../hooks/useCameraStream';
import {
  filterShoppingItems,
  formatShoppingListSpeech,
  type ShoppingFilter,
  type ShoppingItem,
  type VisionAnalysisResult,
} from '../../utils/voxsightLogic';
import { CameraWorkspace } from '../CameraWorkspace';
import { AnalysisResultCard } from '../AnalysisResultCard';

interface SmartShoppingViewProps {
  camera: UseCameraStreamReturn;
  items: ShoppingItem[];
  allergenAlerts: string[];
  preferredCurrency: string;
  isAnalyzing: boolean;
  isSpeaking: boolean;
  aiConfigured: boolean | null;
  analysisError: string | null;
  latestResult: VisionAnalysisResult | null;
  onClearError: () => void;
  onAnalyzeImage: (payload: {
    base64: string;
    mimeType: string;
    previewUrl: string;
    sourceLabel: 'Live camera frame' | 'Uploaded photo';
    question?: string;
  }) => Promise<void>;
  onAddItem: (item: { name: string; quantity: string; category: string; notes: string }) => void;
  onToggleItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onClearChecked: () => void;
  onSpeak: (text: string) => void;
  onStopSpeaking: () => void;
  onAnnounce: (message: string) => void;
}

const CATEGORIES = ['Groceries', 'Produce', 'Dairy Free', 'Pantry', 'Pharmacy', 'Household'];

export function SmartShoppingView({
  camera,
  items,
  allergenAlerts,
  preferredCurrency,
  isAnalyzing,
  isSpeaking,
  aiConfigured,
  analysisError,
  latestResult,
  onClearError,
  onAnalyzeImage,
  onAddItem,
  onToggleItem,
  onDeleteItem,
  onClearChecked,
  onSpeak,
  onStopSpeaking,
  onAnnounce,
}: SmartShoppingViewProps) {
  const [filter, setFilter] = useState<ShoppingFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newCategory, setNewCategory] = useState('Groceries');
  const [newNotes, setNewNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const filteredItems = useMemo(
    () => filterShoppingItems(items, searchQuery, filter),
    [items, searchQuery, filter]
  );

  const pendingCount = items.filter((i) => !i.checked).length;
  const checkedCount = items.filter((i) => i.checked).length;

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned) {
      setFormError('Please enter an item name before adding to your list.');
      return;
    }
    setFormError(null);
    onAddItem({
      name: cleaned,
      quantity: newQty.trim() || '1',
      category: newCategory,
      notes: newNotes.trim(),
    });
    setNewName('');
    setNewQty('1');
    setNewNotes('');
  };

  return (
    <div className="space-y-8">
      <section className="pb-2 border-b vx-divider flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(1.75rem,2.6vw,2.25rem)] font-bold text-[#F1F5F9]">
            Smart Shopping
          </h1>
          <p className="mt-2 text-base vx-text-secondary max-w-2xl leading-relaxed">
            Scan products for brand, price, weight, and allergen warnings, and manage your saved
            shopping list with audio readout.
          </p>
        </div>
        <div className="text-sm vx-text-muted shrink-0">
          Currency: <span className="text-[#F1F5F9] font-semibold">{preferredCurrency}</span>
          {' · '}
          Alerts:{' '}
          <span className="text-[#F1F5F9] font-semibold">
            {allergenAlerts.length > 0 ? allergenAlerts.join(', ') : 'None set'}
          </span>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Product scanner */}
        <div className="xl:col-span-6 space-y-6">
          <CameraWorkspace
            camera={camera}
            activeMode="shopping"
            isAnalyzing={isAnalyzing}
            aiConfigured={aiConfigured}
            analysisError={analysisError}
            onClearError={onClearError}
            onAnalyzeImage={onAnalyzeImage}
            onAnnounce={onAnnounce}
            compact
          />

          {latestResult && latestResult.mode === 'shopping' && (
            <AnalysisResultCard
              result={latestResult}
              isSpeaking={isSpeaking}
              onSpeak={onSpeak}
              onStopSpeaking={onStopSpeaking}
            />
          )}
        </div>

        {/* Saved shopping list */}
        <section
          aria-labelledby="shopping-list-heading"
          className="xl:col-span-6 vx-surface rounded-2xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="shopping-list-heading" className="text-xl font-bold text-[#F1F5F9]">
                Saved shopping list
              </h2>
              <p className="text-sm vx-text-muted mt-0.5 tabular-nums">
                {pendingCount} pending · {checkedCount} checked · Stored locally
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSpeak(formatShoppingListSpeech(items))}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#A78BFA]/20 border border-[#A78BFA]/45 text-sm font-semibold text-[#EDE9FE] hover:bg-[#A78BFA]/30 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              <span>Read List Aloud</span>
            </button>
          </div>

          {/* Add new item form */}
          <form onSubmit={handleAddSubmit} className="space-y-3 pb-5 border-b vx-divider">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8">
                <label htmlFor="shop-item-name" className="block text-sm font-medium vx-text-secondary mb-1.5">
                  Item name
                </label>
                <input
                  id="shop-item-name"
                  type="text"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g. Organic Oat Milk"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B101B] border border-slate-600/45 text-base text-[#F1F5F9] placeholder:text-[#8FA2BC]"
                />
              </div>
              <div className="sm:col-span-4">
                <label htmlFor="shop-item-qty" className="block text-sm font-medium vx-text-secondary mb-1.5">
                  Quantity
                </label>
                <input
                  id="shop-item-qty"
                  type="text"
                  value={newQty}
                  onChange={(e) => setNewQty(e.target.value)}
                  placeholder="1"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B101B] border border-slate-600/45 text-base text-[#F1F5F9] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label htmlFor="shop-item-cat" className="block text-sm font-medium vx-text-secondary mb-1.5">
                  Category
                </label>
                <select
                  id="shop-item-cat"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl bg-[#0B101B] border border-slate-600/45 text-base text-[#F1F5F9]"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-7">
                <label htmlFor="shop-item-notes" className="block text-sm font-medium vx-text-secondary mb-1.5">
                  Notes (optional)
                </label>
                <input
                  id="shop-item-notes"
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="e.g. Check for low sodium"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B101B] border border-slate-600/45 text-base text-[#F1F5F9] placeholder:text-[#8FA2BC]"
                />
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-sm text-red-300 font-medium">
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-[#3B82F6] text-white font-semibold text-base hover:bg-[#2563EB] transition-colors cursor-pointer"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>Add to Shopping List</span>
            </button>
          </form>

          {/* Search & segmented filter */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 vx-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="shop-search" className="sr-only">
                Search shopping items
              </label>
              <input
                id="shop-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search items..."
                className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#0B101B] border border-slate-600/40 text-sm text-[#F1F5F9] placeholder:text-[#8FA2BC]"
              />
            </div>

            <div
              role="group"
              aria-label="Filter shopping items"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0B101B] border border-slate-700/60 shrink-0"
            >
              {(['all', 'pending', 'checked'] as ShoppingFilter[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  aria-pressed={filter === key}
                  className={`min-h-[38px] px-3 rounded-lg text-sm font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                    filter === key
                      ? 'bg-[#1F2D49] text-[#F1F5F9]'
                      : 'vx-text-muted hover:text-[#F1F5F9]'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>

          {/* Items list */}
          {filteredItems.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-base font-semibold text-[#F1F5F9]">No matching items</p>
              <p className="text-sm vx-text-muted mt-1">
                {items.length === 0
                  ? 'Add your first grocery or pharmacy item above.'
                  : 'Try switching your filter or clearing the search field.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-700/45 border-t border-b vx-divider">
              {filteredItems.map((item) => (
                <li key={item.id} className="py-3.5 flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleItem(item.id)}
                    aria-label={`Mark ${item.name} as ${item.checked ? 'pending' : 'checked'}`}
                    aria-pressed={item.checked}
                    className="min-w-[44px] min-h-[44px] -ml-1 rounded-xl flex items-center justify-center hover:bg-[#192338] cursor-pointer shrink-0"
                  >
                    {item.checked ? (
                      <CheckSquare className="w-5 h-5 text-[#22D3EE]" aria-hidden="true" />
                    ) : (
                      <SquareIcon className="w-5 h-5 text-slate-400" aria-hidden="true" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1 pt-1.5">
                    <p
                      className={`text-base font-semibold ${
                        item.checked ? 'line-through vx-text-muted' : 'text-[#F1F5F9]'
                      }`}
                    >
                      {item.name}
                    </p>
                    <p className="text-sm vx-text-muted mt-0.5 tabular-nums">
                      <span>{item.quantity}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{item.category}</span>
                      {item.isSample && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>Sample starter item</span>
                        </>
                      )}
                    </p>
                    {item.notes && (
                      <p className="text-sm vx-text-secondary mt-1">{item.notes}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    aria-label={`Delete '${item.name}'`}
                    className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center vx-text-muted hover:text-red-300 hover:bg-red-950/35 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {checkedCount > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClearChecked}
                className="min-h-[42px] px-4 rounded-xl bg-[#192338] border border-slate-600/40 text-sm font-semibold vx-text-secondary hover:text-white transition-colors cursor-pointer"
              >
                Clear {checkedCount} checked {checkedCount === 1 ? 'item' : 'items'}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
