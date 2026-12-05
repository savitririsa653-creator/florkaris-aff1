-- Florkaris Aff — Sample Product Radar Catalog Seed
-- Clearly marked with is_sample = TRUE and source_provider = 'sample_catalog'.
-- Replace or supplement via Shopee Affiliate / TikTok Shop API providers in production.

INSERT INTO public.products (
  external_id, source_provider, is_sample, name, image_url, platform,
  product_url, price, currency, estimated_commission, commission_rate,
  trend_score, trend_label, category
) VALUES
(
  'sample-tt-mic-01', 'sample_catalog', TRUE,
  'Dual-Channel Wireless Lavalier Mic Pro',
  '/src/assets/images/product_wireless_mic_1796441346065.jpg',
  'TikTok', 'https://www.tiktok.com/shop', 289000, 'IDR',
  'Rp 34.680', 12.00, 94, 'High Demand', 'Creator Gear'
),
(
  'sample-sp-light-02', 'sample_catalog', TRUE,
  'Portable Bi-Color LED Studio Fill Light',
  '/src/assets/images/product_ring_light_1796441345797.jpg',
  'Shopee', 'https://shopee.co.id', 175000, 'IDR',
  'Rp 17.500', 10.00, 88, 'Rising Fast', 'Creator Gear'
),
(
  'sample-tt-serum-03', 'sample_catalog', TRUE,
  'Lumina Vitamin C 10% Brightening Serum 30ml',
  '/src/assets/images/product_vitamin_serum_1796441346223.jpg',
  'TikTok', 'https://www.tiktok.com/shop', 129000, 'IDR',
  'Rp 19.350', 15.00, 96, 'Viral Trend', 'Beauty & Skincare'
),
(
  'sample-sp-tripod-04', 'sample_catalog', TRUE,
  'Magnetic Aluminum Foldable Phone Tripod Stand',
  '/src/assets/images/product_phone_tripod_1796441346897.jpg',
  'Shopee', 'https://shopee.co.id', 215000, 'IDR',
  'Rp 21.500', 10.00, 82, 'Steady Growth', 'Mobile Accessories'
),
(
  'sample-tt-tumbler-05', 'sample_catalog', TRUE,
  'Insulated Matte Navy Stainless Tumbler 1180ml',
  '/src/assets/images/product_insulated_tumbler_1796441347596.jpg',
  'TikTok', 'https://www.tiktok.com/shop', 159000, 'IDR',
  'Rp 19.080', 12.00, 91, 'High Demand', 'Home & Lifestyle'
)
ON CONFLICT DO NOTHING;
