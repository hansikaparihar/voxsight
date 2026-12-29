import { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckSquare,
  Plus,
  Search,
  Square as SquareIcon,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { UseCameraStreamReturn } from '../../hooks/useCameraStream';
import type { UseLiveVisualAssistantReturn } from '../../hooks/useLiveVisualAssistant';
import type { UseSpeechEngineReturn } from '../../hooks/useSpeechEngine';
import type { AppLanguage } from '../../utils/i18n';
import {
  filterShoppingItems,
  formatShoppingListSpeech,
  type FollowUpMessage,
  type SavedProduct,
  type ShoppingFilter,
  type ShoppingItem,
  type VisionAnalysisResult,
} from '../../utils/voxsightLogic';
import { AnalysisResultCard } from '../AnalysisResultCard';
import { CameraWorkspace } from '../CameraWorkspace';
import { IllustrationFrame, VOXSIGHT_ART } from '../IllustratedGraphics';

interface SmartShoppingViewProps {
  language: AppLanguage;
  pipAnimations?: boolean;
  nightMode?: boolean;
  camera: UseCameraStreamReturn;
  live?: UseLiveVisualAssistantReturn;
  speech: UseSpeechEngineReturn;
  items: ShoppingItem[];
  savedProducts: SavedProduct[];
  favoriteBrands: string[];
  favoriteCategories: string[];
  budgetRange: string;
  isAnalyzing: boolean;
  aiConfigured: boolean | null;
  analysisError: string | null;
  latestResult: VisionAnalysisResult | null;
  hasImageInMemory: boolean;
  followUpMessages: FollowUpMessage[];
  isAskingFollowUp: boolean;
  onClearError: () => void;
  onAnalyzeImage: (payload: {
    base64: string;
    mimeType: string;
    previewUrl: string;
    sourceLabel: 'Live camera frame' | 'Uploaded photo';
    question?: string;
    barcodeValue?: string;
    signature?: number[];
  }) => Promise<void>;
  onStartLiveAssistance?: () => void;
  onPauseLiveAnalysis?: () => void;
  onResumeLiveAnalysis?: () => void;
  onWhatCanYouSee?: () => void;
  onCheckSceneChanges?: () => void;
  onToggleFlashlight?: () => Promise<void>;
  onAskFollowUp: (question: string) => Promise<void>;
  onVoiceFollowUp: (handler: (text: string) => void) => void;
  onAddItem: (item: { name: string; quantity: string; category: string; notes: string }) => void;
  onToggleItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onClearChecked: () => void;
  onSaveProductManual: (product: Omit<SavedProduct, 'id' | 'createdAt'>) => void;
  onSaveProductFromResult: (result: VisionAnalysisResult) => void;
  onAddShoppingFromResult: (result: VisionAnalysisResult) => void;
  onDeleteSavedProduct: (id: string) => void;
  onAddSavedProductToList: (product: SavedProduct) => void;
  onAnnounce: (msg: string) => void;
}

const CATEGORIES = [
  'Groceries',
  'Produce',
  'Dairy',
  'Pantry',
  'Pharmacy',
  'Personal Care',
  'Household',
];

export function SmartShoppingView({
  language,
  pipAnimations = true,
  nightMode = false,
  camera,
  live,
  speech,
  items,
  savedProducts,
  favoriteBrands,
  favoriteCategories,
  budgetRange,
  isAnalyzing,
  aiConfigured,
  analysisError,
  latestResult,
  hasImageInMemory,
  followUpMessages,
  isAskingFollowUp,
  onClearError,
  onAnalyzeImage,
  onStartLiveAssistance,
  onPauseLiveAnalysis,
  onResumeLiveAnalysis,
  onWhatCanYouSee,
  onCheckSceneChanges,
  onToggleFlashlight,
  onAskFollowUp,
  onVoiceFollowUp,
  onAddItem,
  onToggleItem,
  onDeleteItem,
  onClearChecked,
  onSaveProductManual,
  onSaveProductFromResult,
  onAddShoppingFromResult,
  onDeleteSavedProduct,
  onAddSavedProductToList,
  onAnnounce,
}: SmartShoppingViewProps) {
  const [activeTab, setActiveTab] = useState<'list' | 'products'>('list');
  const [filter, setFilter] = useState<ShoppingFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newCategory, setNewCategory] = useState('Groceries');
  const [newNotes, setNewNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [prodName, setProdName] = useState('');
  const [prodBrand, setProdBrand] = useState('');
  const [prodPrice, setProdPrice] = useState('');

  const filteredItems = useMemo(
    () => filterShoppingItems(items, searchQuery, filter),
    [items, searchQuery, filter]
  );

  const pendingCount = items.filter((i) => !i.checked).length;
  const checkedCount = items.filter((i) => i.checked).length;

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setFormError('Please enter an item name.');
      return;
    }
    setFormError(null);
    onAddItem({
      name: newName.trim(),
      quantity: newQty.trim() || '1',
      category: newCategory,
      notes: newNotes.trim(),
    });
    setNewName('');
    setNewQty('1');
    setNewNotes('');
  };

  const handleAddSavedProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return;
    onSaveProductManual({
      name: prodName.trim(),
      brand: prodBrand.trim(),
      category: favoriteCategories[0] || 'Groceries',
      priceText: prodPrice.trim(),
      barcode: '',
      notes: '',
    });
    setProdName('');
    setProdBrand('');
    setProdPrice('');
  };

  return (
    <div className="space-y-6">
      {/* Distinct Warm Butter-Yellow Shopping Banner */}
      <section className="rounded-3xl border border-[#DEC981] bg-[#F9F2DC] overflow-hidden grid grid-cols-1 md:grid-cols-12 items-center">
        <div className="md:col-span-8 p-6 sm:p-7 space-y-2">
          <h1 className="text-[clamp(1.75rem,2.6vw,2.25rem)] font-extrabold text-[#5B4917]">
            {language === 'hi' ? 'स्मार्ट शॉपिंग' : 'Smart Shopping'}
          </h1>
          <p className="text-base vx-text-secondary max-w-2xl leading-relaxed">
            Scan products and packaging, hear colours and INR price cues, detect barcodes where
            supported, and keep your shopping list & favourites organised.
          </p>
          {(favoriteBrands.length > 0 || budgetRange) && (
            <p className="text-xs font-bold text-[#5B4917] pt-1">
              {favoriteBrands.length > 0 ? `Brands: ${favoriteBrands.join(', ')}` : ''}
              {favoriteBrands.length > 0 && budgetRange ? ' · ' : ''}
              {budgetRange ? `Budget: ${budgetRange}` : ''}
            </p>
          )}
        </div>
        <IllustrationFrame
          src={VOXSIGHT_ART.shopping}
          alt="Documentary kitchen counter photograph with a sage woven cotton tote of fresh greens, glass jars of lentils and oats, and kraft bag"
          className="md:col-span-4 w-full h-36 md:h-full md:min-h-[148px] border-t md:border-t-0 md:border-l border-white/60"
        />
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-6 space-y-6">
          <CameraWorkspace
            camera={camera}
            live={live}
            activeMode="shopping"
            language={language}
            isAnalyzing={isAnalyzing}
            aiConfigured={aiConfigured}
            analysisError={analysisError}
            pipAnimations={pipAnimations}
            nightMode={nightMode}
            onClearError={onClearError}
            onAnalyzeImage={onAnalyzeImage}
            onStartLiveAssistance={onStartLiveAssistance}
            onPauseLiveAnalysis={onPauseLiveAnalysis}
            onResumeLiveAnalysis={onResumeLiveAnalysis}
            onWhatCanYouSee={onWhatCanYouSee}
            onCheckSceneChanges={onCheckSceneChanges}
            onToggleFlashlight={onToggleFlashlight}
            onAnnounce={onAnnounce}
            compact
            enableBarcode
          />

          {latestResult && latestResult.mode === 'shopping' && (
            <AnalysisResultCard
              result={latestResult}
              language={language}
              isSpeaking={speech.isSpeaking}
              isPaused={speech.isPaused}
              onSpeak={(text) => speech.speak(text, { force: true })}
              onPause={speech.pause}
              onResume={speech.resume}
              onStopSpeaking={speech.stop}
              hasImageInMemory={hasImageInMemory}
              followUpMessages={followUpMessages}
              isAskingFollowUp={isAskingFollowUp}
              onAskFollowUp={onAskFollowUp}
              onVoiceFollowUp={onVoiceFollowUp}
              onSaveProduct={onSaveProductFromResult}
              onAddToShoppingList={onAddShoppingFromResult}
            />
          )}
        </div>

        {/* Right panel: Shopping List / Saved Products switcher */}
        <section className="xl:col-span-6 vx-surface rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Shopping sections"
              className="inline-flex items-center p-1 rounded-2xl bg-[#EFE8DA] border border-[#E1D8C8]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'list'}
                onClick={() => setActiveTab('list')}
                className={`min-h-[40px] px-4 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap ${
                  activeTab === 'list'
                    ? 'bg-[#FFFFFF] text-[#39483B] border border-[#E1D8C8] shadow-xs'
                    : 'vx-text-secondary hover:text-[#39483B]'
                }`}
              >
                Shopping List ({pendingCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'products'}
                onClick={() => setActiveTab('products')}
                className={`min-h-[40px] px-4 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap ${
                  activeTab === 'products'
                    ? 'bg-[#FFFFFF] text-[#39483B] border border-[#E1D8C8] shadow-xs'
                    : 'vx-text-secondary hover:text-[#39483B]'
                }`}
              >
                Saved Products ({savedProducts.length})
              </button>
            </div>

            {activeTab === 'list' && (
              <button
                type="button"
                onClick={() => speech.speak(formatShoppingListSpeech(items, language), { force: true })}
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-2xl bg-[#EEF2E9] border border-[#B8C5A8] text-sm font-bold text-[#39483B] hover:bg-[#E4EAD9] cursor-pointer whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4 text-[#565D41]" aria-hidden="true" />
                <span>Read List</span>
              </button>
            )}
          </div>

          {activeTab === 'list' ? (
            <div className="space-y-5">
              <form onSubmit={handleAddItem} className="space-y-3 pb-4 border-b vx-divider">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-8">
                    <label
                      htmlFor="shop-name"
                      className="block text-sm font-semibold vx-text-secondary mb-1"
                    >
                      Item name
                    </label>
                    <input
                      id="shop-name"
                      type="text"
                      value={newName}
                      onChange={(e) => {
                        setNewName(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Add grocery or pharmacy item"
                      className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm sm:text-base text-[#40392F] placeholder:text-[#7E7566]"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="shop-qty"
                      className="block text-sm font-semibold vx-text-secondary mb-1"
                    >
                      Quantity
                    </label>
                    <input
                      id="shop-qty"
                      type="text"
                      value={newQty}
                      onChange={(e) => setNewQty(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm sm:text-base text-[#40392F] tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="shop-cat"
                      className="block text-sm font-semibold vx-text-secondary mb-1"
                    >
                      Category
                    </label>
                    <select
                      id="shop-cat"
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm sm:text-base text-[#40392F]"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-7">
                    <label
                      htmlFor="shop-notes"
                      className="block text-sm font-semibold vx-text-secondary mb-1"
                    >
                      Notes (optional)
                    </label>
                    <input
                      id="shop-notes"
                      type="text"
                      value={newNotes}
                      onChange={(e) => setNewNotes(e.target.value)}
                      placeholder="e.g. Check expiry or INR price"
                      className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm sm:text-base text-[#40392F] placeholder:text-[#7E7566]"
                    />
                  </div>
                </div>

                {formError && (
                  <p role="alert" className="text-sm text-[#843D2D] font-semibold">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-2xl bg-[#39483B] text-white font-bold text-sm hover:bg-[#2D392F] cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Add Item</span>
                </button>
              </form>

              <div className="flex flex-col sm:flex-row gap-3">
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
                    placeholder="Search list..."
                    className="w-full min-h-[42px] pl-9 pr-3 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm text-[#40392F] placeholder:text-[#7E7566]"
                  />
                </div>
                <div
                  role="group"
                  aria-label="Filter items"
                  className="inline-flex p-1 rounded-2xl bg-[#EFE8DA] border border-[#E1D8C8] shrink-0"
                >
                  {(['all', 'pending', 'checked'] as ShoppingFilter[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      aria-pressed={filter === key}
                      className={`min-h-[34px] px-3 rounded-xl text-xs font-bold capitalize cursor-pointer ${
                        filter === key
                          ? 'bg-[#FFFFFF] text-[#39483B] shadow-xs'
                          : 'vx-text-secondary hover:text-[#39483B]'
                      }`}
                    >
                      {key}
                    </button>
                  ))}
                </div>
              </div>

              {filteredItems.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-5 text-center">
                  <IllustrationFrame
                    src={items.length === 0 ? VOXSIGHT_ART.list : VOXSIGHT_ART.emptyCalm}
                    alt="Calm illustration for an empty shopping list"
                    className="w-32 h-24 rounded-2xl border border-[#E1D8C8]"
                  />
                  <p className="text-sm vx-text-muted max-w-xs">
                    {items.length === 0
                      ? 'Your shopping list is clean and empty. Add items above or scan a product.'
                      : 'No items match your current filter.'}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#E1D8C8] border-t border-b vx-divider">
                  {filteredItems.map((item) => (
                    <li key={item.id} className="py-3 flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => onToggleItem(item.id)}
                        aria-label={`Mark ${item.name} as ${item.checked ? 'pending' : 'checked'}`}
                        aria-pressed={item.checked}
                        className="min-w-[42px] min-h-[42px] -ml-1 rounded-xl flex items-center justify-center hover:bg-[#EFE8DA] cursor-pointer shrink-0"
                      >
                        {item.checked ? (
                          <CheckSquare className="w-5 h-5 text-[#39483B]" aria-hidden="true" />
                        ) : (
                          <SquareIcon className="w-5 h-5 text-[#7E7566]" aria-hidden="true" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1 pt-1">
                        <p
                          className={`text-base font-bold ${item.checked ? 'line-through vx-text-muted' : 'text-[#39483B]'}`}
                        >
                          {item.name}
                        </p>
                        <p className="text-xs vx-text-muted tabular-nums mt-0.5">
                          {item.quantity} · {item.category}
                        </p>
                        {item.notes && (
                          <p className="text-sm vx-text-secondary mt-0.5">{item.notes}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        aria-label={`Delete '${item.name}'`}
                        className="min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center vx-text-muted hover:text-[#843D2D] hover:bg-[#FAEEEA] cursor-pointer"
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
                    className="min-h-[40px] px-4 rounded-xl bg-[#FFFFFF] border border-[#D4C9B6] text-xs font-bold vx-text-secondary hover:bg-[#EFE8DA] cursor-pointer"
                  >
                    Clear {checkedCount} checked
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <form onSubmit={handleAddSavedProduct} className="space-y-3 pb-4 border-b vx-divider">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label
                      htmlFor="prod-name"
                      className="block text-xs font-semibold vx-text-secondary mb-1"
                    >
                      Product name
                    </label>
                    <input
                      id="prod-name"
                      type="text"
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      placeholder="Product name"
                      className="w-full min-h-[42px] px-3 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm text-[#40392F] placeholder:text-[#7E7566]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prod-brand"
                      className="block text-xs font-semibold vx-text-secondary mb-1"
                    >
                      Brand
                    </label>
                    <input
                      id="prod-brand"
                      type="text"
                      value={prodBrand}
                      onChange={(e) => setProdBrand(e.target.value)}
                      placeholder="Optional"
                      className="w-full min-h-[42px] px-3 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm text-[#40392F] placeholder:text-[#7E7566]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prod-price"
                      className="block text-xs font-semibold vx-text-secondary mb-1"
                    >
                      Price (INR)
                    </label>
                    <input
                      id="prod-price"
                      type="text"
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      placeholder="e.g. ₹120"
                      className="w-full min-h-[42px] px-3 rounded-2xl bg-[#FAF7F0] border border-[#C9BDA8] text-sm text-[#40392F] tabular-nums placeholder:text-[#7E7566]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-2xl bg-[#39483B] text-white text-sm font-bold hover:bg-[#2D392F] cursor-pointer"
                >
                  <Bookmark className="w-4 h-4" aria-hidden="true" />
                  <span>Save Product</span>
                </button>
              </form>

              {savedProducts.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-5 text-center">
                  <IllustrationFrame
                    src={VOXSIGHT_ART.emptyCalm}
                    alt="Calm empty state for saved favourite products"
                    className="w-32 h-24 rounded-2xl border border-[#E1D8C8]"
                  />
                  <p className="text-sm vx-text-muted max-w-xs">
                    No favourite products saved yet. Scan packaging on the left or add one above.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#E1D8C8] border-t border-b vx-divider">
                  {savedProducts.map((prod) => (
                    <li key={prod.id} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-base font-bold text-[#39483B]">{prod.name}</p>
                        <p className="text-xs vx-text-muted mt-0.5 tabular-nums">
                          {[
                            prod.brand,
                            prod.category,
                            prod.priceText,
                            prod.barcode && `Code ${prod.barcode}`,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Favourite product'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onAddSavedProductToList(prod)}
                          className="min-h-[38px] px-3 rounded-xl bg-[#EEF2E9] border border-[#B8C5A8] text-xs font-bold text-[#2D392F] hover:bg-[#DCECE1] cursor-pointer whitespace-nowrap"
                        >
                          + List
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSavedProduct(prod.id)}
                          aria-label={`Delete saved product ${prod.name}`}
                          className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center vx-text-muted hover:text-[#843D2D] hover:bg-[#FAEEEA] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
