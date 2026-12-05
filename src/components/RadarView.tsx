import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Heart,
  Package,
  Plus,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { apiFetch, ApiError, formatIdr, sanitizeExternalUrl } from '../lib/api';
import type { RadarProduct, TrackedProduct } from '../types';

const ProductThumbnail: React.FC<{ product: RadarProduct }> = ({ product }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const hasImage = Boolean(product.image_url) && !imgFailed;

  if (hasImage) {
    return (
      <img
        src={product.image_url}
        alt={product.name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-44 w-full object-cover bg-[#F4F7FC]"
      />
    );
  }

  return (
    <div className="h-44 w-full bg-gradient-to-br from-[#F4F7FC] via-white to-[#EBF2FF] flex flex-col items-center justify-center p-4 text-center border-b border-slate-100">
      <Package className="h-8 w-8 text-[#3B7DDD]/60 mb-2" />
      <span className="text-xs font-medium text-[#153D77] line-clamp-2 max-w-[200px]">
        {product.name}
      </span>
      <span className="mt-1 text-[11px] text-slate-400">{product.category}</span>
    </div>
  );
};

export const RadarView: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'discover' | 'favorites' | 'tracked'>('discover');
  const [products, setProducts] = useState<RadarProduct[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [tracked, setTracked] = useState<TrackedProduct[]>([]);
  const [usingSampleData, setUsingSampleData] = useState(true);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState('All');
  const [category, setCategory] = useState('All');
  const [notice, setNotice] = useState('');

  const [customName, setCustomName] = useState('');
  const [customPlatform, setCustomPlatform] = useState<'TikTok' | 'Shopee'>('TikTok');
  const [customUrl, setCustomUrl] = useState('');
  const [customTarget, setCustomTarget] = useState('1');

  const loadRadar = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (platform !== 'All') params.set('platform', platform);
      if (category !== 'All') params.set('category', category);

      const [catalogRes, trackedRes] = await Promise.all([
        apiFetch<{
          products: RadarProduct[];
          categories: string[];
          meta: { usingSampleData: boolean };
        }>(`/api/radar/products?${params.toString()}`),
        apiFetch<{ tracked: TrackedProduct[] }>('/api/radar/tracked'),
      ]);

      setProducts(catalogRes.products);
      setCategories(catalogRes.categories);
      setUsingSampleData(catalogRes.meta.usingSampleData);
      setTracked(trackedRes.tracked);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRadar();
  }, [platform, category]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadRadar();
  };

  const toggleFavorite = async (product: RadarProduct) => {
    const res = await apiFetch<{ isFavorite: boolean }>(
      `/api/radar/favorites/${product.id}`,
      { method: 'POST' }
    );
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, isFavorite: res.isFavorite } : p))
    );
  };

  const addToTrackingList = async (product: RadarProduct) => {
    setNotice('');
    try {
      await apiFetch('/api/radar/tracked', {
        method: 'POST',
        body: JSON.stringify({
          product_id: product.id,
          product_name: product.name,
          platform: product.platform,
          product_url: product.product_url,
          target_posts: 1,
        }),
      });
      setNotice(`Added "${product.name}" to your personal tracking list.`);
      await loadRadar();
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : 'Unable to add product.');
    }
  };

  const addCustomTracked = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    try {
      await apiFetch('/api/radar/tracked', {
        method: 'POST',
        body: JSON.stringify({
          product_name: customName.trim(),
          platform: customPlatform,
          product_url: customUrl.trim(),
          target_posts: Number(customTarget),
        }),
      });
      setCustomName('');
      setCustomUrl('');
      setCustomTarget('1');
      await loadRadar();
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : 'Unable to add item.');
    }
  };

  const updateTrackedStatus = async (
    id: string,
    nextStatus: TrackedProduct['status']
  ) => {
    await apiFetch(`/api/radar/tracked/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    setTracked((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: nextStatus } : item))
    );
  };

  const removeTracked = async (id: string) => {
    await apiFetch(`/api/radar/tracked/${id}`, { method: 'DELETE' });
    await loadRadar();
  };

  const visibleProducts =
    activeSubTab === 'favorites' ? products.filter((p) => p.isFavorite) : products;

  return (
    <div className="space-y-6">
      {/* Spark Filter & Sub-tab Card */}
      <div className="spark-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#F4F7FC] p-1 self-start">
            <button
              type="button"
              onClick={() => setActiveSubTab('discover')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap min-h-[36px] ${
                activeSubTab === 'discover'
                  ? 'bg-white text-[#153D77] font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-[#153D77]'
              }`}
            >
              Catalog
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('favorites')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap min-h-[36px] ${
                activeSubTab === 'favorites'
                  ? 'bg-white text-[#153D77] font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-[#153D77]'
              }`}
            >
              Favorites ({products.filter((p) => p.isFavorite).length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('tracked')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap min-h-[36px] ${
                activeSubTab === 'tracked'
                  ? 'bg-white text-[#153D77] font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-[#153D77]'
              }`}
            >
              Tracking List ({tracked.length})
            </button>
          </div>

          {usingSampleData && activeSubTab !== 'tracked' && (
            <span className="text-xs font-medium text-[#2469CE]">
              Provider mode: Sample Affiliate Catalog
            </span>
          )}
        </div>

        {activeSubTab !== 'tracked' && (
          <form onSubmit={handleSearchSubmit} className="flex flex-col lg:flex-row gap-3 pt-1">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products by name or category..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm focus:border-[#2469CE] focus:outline-none min-h-[44px]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                aria-label="Filter by platform"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm min-h-[44px]"
              >
                <option value="All">All Platforms</option>
                <option value="TikTok">TikTok</option>
                <option value="Shopee">Shopee</option>
              </select>

              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Filter by category"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm min-h-[44px]"
              >
                <option value="All">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                className="rounded-lg bg-[#153D77] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4E96] min-h-[44px]"
              >
                Search
              </button>
            </div>
          </form>
        )}
      </div>

      {usingSampleData && activeSubTab !== 'tracked' && (
        <div className="spark-card px-4 py-3 text-xs text-slate-700 bg-[#EBF2FF]/60">
          <strong className="text-[#153D77]">Sample Affiliate Data Notice:</strong>{' '}
          No live Shopee Affiliate or TikTok Shop API keys are configured on the server. Items shown below are clearly labeled sample records routed through the provider integration layer.
        </div>
      )}

      {notice && (
        <div className="spark-card px-4 py-2.5 text-xs text-[#153D77]">
          {notice}
        </div>
      )}

      {activeSubTab !== 'tracked' ? (
        loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-80 spark-card animate-pulse" />
            ))}
          </div>
        ) : visibleProducts.length === 0 ? (
          <div className="spark-card p-10 text-center">
            <p className="text-sm font-semibold text-[#153D77]">
              {activeSubTab === 'favorites'
                ? 'No favorite products saved yet'
                : 'No matching products found'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {activeSubTab === 'favorites'
                ? 'Tap the heart button on any product card to bookmark it here.'
                : 'Try adjusting your platform, category, or search term.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {visibleProducts.map((product) => {
              const safeUrl = sanitizeExternalUrl(product.product_url);
              return (
                <article
                  key={product.id}
                  className="spark-card overflow-hidden flex flex-col"
                >
                  <ProductThumbnail product={product} />

                  <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>
                          {product.platform} · {product.category}
                        </span>
                        {product.is_sample && (
                          <span className="font-mono text-[11px] font-medium text-[#2469CE]">
                            Sample Data
                          </span>
                        )}
                      </div>

                      <h3 className="font-display text-sm font-semibold text-[#153D77] leading-snug">
                        {product.name}
                      </h3>

                      <div className="flex items-baseline justify-between pt-1">
                        <span className="font-mono text-base font-bold text-[#153D77] tabular-nums">
                          {formatIdr(product.price)}
                        </span>
                        <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                          Est. {product.estimated_commission || 'Variable'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-slate-600 pt-0.5">
                        <TrendingUp className="h-3.5 w-3.5 text-[#2469CE]" />
                        <span>
                          {product.trend_label} · Index {product.trend_score}/100
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => toggleFavorite(product)}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors min-h-[40px] min-w-[40px] inline-flex items-center justify-center ${
                          product.isFavorite
                            ? 'border-red-200 bg-red-50 text-red-600'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                        aria-label={product.isFavorite ? 'Remove favorite' : 'Save to favorites'}
                      >
                        <Heart className={`h-4 w-4 ${product.isFavorite ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        disabled={product.isTracked}
                        onClick={() => addToTrackingList(product)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#153D77] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1D4E96] disabled:bg-[#EBF2FF] disabled:text-[#153D77] transition-colors min-h-[40px]"
                      >
                        {product.isTracked ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span>In Tracking List</span>
                          </>
                        ) : (
                          <>
                            <Bookmark className="h-3.5 w-3.5" />
                            <span>Track Product</span>
                          </>
                        )}
                      </button>

                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-slate-200 p-2 text-[#2469CE] hover:bg-[#EBF2FF] min-h-[40px] min-w-[40px] inline-flex items-center justify-center"
                          aria-label={`Open ${product.name} product link`}
                        >
                          <ArrowUpRight className="h-4 w-4" />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-6">
          <form
            onSubmit={addCustomTracked}
            className="spark-card p-5 space-y-4"
          >
            <h3 className="font-display text-sm font-semibold text-[#153D77]">
              Add Custom Product to Tracking List
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Product name"
                className="lg:col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
              />
              <select
                value={customPlatform}
                onChange={(e) => setCustomPlatform(e.target.value as 'TikTok' | 'Shopee')}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm min-h-[44px]"
              >
                <option value="TikTok">TikTok</option>
                <option value="Shopee">Shopee</option>
              </select>
              <input
                type="url"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="Product URL (optional)"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#153D77] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4E96] min-h-[44px]"
              >
                <Plus className="h-4 w-4" />
                <span>Add Item</span>
              </button>
            </div>
          </form>

          {tracked.length === 0 ? (
            <div className="spark-card p-10 text-center">
              <p className="text-sm font-semibold text-[#153D77]">Your tracking list is empty</p>
              <p className="mt-1 text-xs text-slate-500">
                Add items from the Product Radar catalog or enter a custom affiliate product above.
              </p>
            </div>
          ) : (
            <div className="spark-card divide-y divide-slate-100">
              {tracked.map((item) => {
                const safeUrl = sanitizeExternalUrl(item.product_url);
                return (
                  <div
                    key={item.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F8FAFE]/70"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-[#153D77] truncate">
                        {item.product_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.platform} · Added {item.created_at.slice(0, 10)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={item.status}
                        onChange={(e) =>
                          updateTrackedStatus(
                            item.id,
                            e.target.value as TrackedProduct['status']
                          )
                        }
                        aria-label={`Status for ${item.product_name}`}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium min-h-[38px]"
                      >
                        <option value="Queued">Queued</option>
                        <option value="Filming">Filming</option>
                        <option value="Active">Active</option>
                        <option value="Completed">Completed</option>
                      </select>

                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-slate-200 p-2 text-[#2469CE] hover:bg-[#EBF2FF] min-h-[38px] min-w-[38px] inline-flex items-center justify-center"
                          aria-label="Open product URL"
                        >
                          <ArrowUpRight className="h-4 w-4" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => removeTracked(item.id)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 min-h-[38px] min-w-[38px] inline-flex items-center justify-center"
                        aria-label={`Remove ${item.product_name}`}
                      >
                        <Trash2 className="h-4 w-4" />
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
};
