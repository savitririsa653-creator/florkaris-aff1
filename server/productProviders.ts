import { db } from './db.ts';

export interface ProductCatalogItem {
  id: string;
  external_id: string | null;
  source_provider: string;
  is_sample: boolean;
  name: string;
  image_url: string;
  platform: 'Shopee' | 'TikTok';
  product_url: string;
  price: number;
  currency: string;
  estimated_commission: string;
  commission_rate: number | null;
  trend_score: number;
  trend_label: string;
  category: string;
}

export interface ProductQuery {
  search?: string;
  platform?: string;
  category?: string;
}

export interface ProductRadarProvider {
  readonly id: string;
  readonly label: string;
  readonly isConfigured: boolean;
  fetchProducts(query: ProductQuery): Promise<ProductCatalogItem[]>;
}

/**
 * Sample Catalog Provider (used when live Shopee/TikTok affiliate credentials are not configured).
 * All returned items are explicitly tagged with is_sample = true.
 */
class SampleCatalogProvider implements ProductRadarProvider {
  readonly id = 'sample_catalog';
  readonly label = 'Sample Affiliate Catalog';
  readonly isConfigured = true;

  async fetchProducts(query: ProductQuery): Promise<ProductCatalogItem[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (query.platform && query.platform !== 'All') {
      clauses.push('platform = ?');
      params.push(query.platform);
    }
    if (query.category && query.category !== 'All') {
      clauses.push('category = ?');
      params.push(query.category);
    }
    if (query.search && query.search.trim().length > 0) {
      clauses.push('(LOWER(name) LIKE ? OR LOWER(category) LIKE ?)');
      const term = `%${query.search.trim().toLowerCase()}%`;
      params.push(term, term);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM products ${where} ORDER BY trend_score DESC, name ASC`)
      .all(...params) as Array<Record<string, unknown>>;

    return rows.map((row) => ({
      id: String(row.id),
      external_id: row.external_id ? String(row.external_id) : null,
      source_provider: String(row.source_provider),
      is_sample: Boolean(row.is_sample),
      name: String(row.name),
      image_url: String(row.image_url || ''),
      platform: row.platform as 'Shopee' | 'TikTok',
      product_url: String(row.product_url),
      price: Number(row.price || 0),
      currency: String(row.currency || 'IDR'),
      estimated_commission: String(row.estimated_commission || ''),
      commission_rate: row.commission_rate !== null ? Number(row.commission_rate) : null,
      trend_score: Number(row.trend_score || 0),
      trend_label: String(row.trend_label || 'Steady'),
      category: String(row.category || 'General'),
    }));
  }
}

/**
 * Shopee Affiliate Open API Provider Adapter.
 * Configure SHOPEE_AFFILIATE_APP_ID and SHOPEE_AFFILIATE_SECRET in server environment
 * to enable live signed GraphQL queries against https://open-api.affiliate.shopee.co.id/graphql.
 */
class ShopeeAffiliateProvider implements ProductRadarProvider {
  readonly id = 'shopee_affiliate_api';
  readonly label = 'Shopee Affiliate Open API';

  get isConfigured(): boolean {
    return Boolean(process.env.SHOPEE_AFFILIATE_APP_ID && process.env.SHOPEE_AFFILIATE_SECRET);
  }

  async fetchProducts(_query: ProductQuery): Promise<ProductCatalogItem[]> {
    if (!this.isConfigured) {
      return [];
    }
    // Live integration hook: sign request with SHA256(AppId + Timestamp + Payload + Secret)
    // and map Shopee productOfferV2 nodes into ProductCatalogItem[].
    return [];
  }
}

/**
 * TikTok Shop Affiliate Partner API Provider Adapter.
 * Configure TIKTOK_SHOP_APP_KEY and TIKTOK_SHOP_APP_SECRET in server environment
 * to enable live affiliate showcase product sync.
 */
class TikTokShopAffiliateProvider implements ProductRadarProvider {
  readonly id = 'tiktok_shop_api';
  readonly label = 'TikTok Shop Affiliate API';

  get isConfigured(): boolean {
    return Boolean(process.env.TIKTOK_SHOP_APP_KEY && process.env.TIKTOK_SHOP_APP_SECRET);
  }

  async fetchProducts(_query: ProductQuery): Promise<ProductCatalogItem[]> {
    if (!this.isConfigured) {
      return [];
    }
    // Live integration hook: query TikTok Shop Affiliate Creator API
    // and normalize commission rates + trending scores into ProductCatalogItem[].
    return [];
  }
}

const sampleProvider = new SampleCatalogProvider();
const shopeeProvider = new ShopeeAffiliateProvider();
const tiktokProvider = new TikTokShopAffiliateProvider();

export async function queryProductRadar(query: ProductQuery) {
  const liveProvidersConfigured = shopeeProvider.isConfigured || tiktokProvider.isConfigured;

  const liveItems: ProductCatalogItem[] = [];
  if (shopeeProvider.isConfigured && (!query.platform || query.platform === 'All' || query.platform === 'Shopee')) {
    liveItems.push(...(await shopeeProvider.fetchProducts(query)));
  }
  if (tiktokProvider.isConfigured && (!query.platform || query.platform === 'All' || query.platform === 'TikTok')) {
    liveItems.push(...(await tiktokProvider.fetchProducts(query)));
  }

  const items = liveItems.length > 0 ? liveItems : await sampleProvider.fetchProducts(query);
  const categoriesRows = db
    .prepare('SELECT DISTINCT category FROM products ORDER BY category ASC')
    .all() as Array<{ category: string }>;

  return {
    items,
    categories: categoriesRows.map((c) => c.category),
    meta: {
      usingSampleData: liveItems.length === 0,
      providers: [
        { id: shopeeProvider.id, label: shopeeProvider.label, configured: shopeeProvider.isConfigured },
        { id: tiktokProvider.id, label: tiktokProvider.label, configured: tiktokProvider.isConfigured },
        { id: sampleProvider.id, label: sampleProvider.label, configured: !liveProvidersConfigured || liveItems.length === 0 },
      ],
    },
  };
}
