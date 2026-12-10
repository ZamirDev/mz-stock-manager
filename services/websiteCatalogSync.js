import { websiteSupabase } from '../database/websiteSupabase';

const normalizeList = (value) => {
  if (Array.isArray(value)) return value.map(v => String(v).trim()).filter(Boolean);
  if (typeof value === 'string') {
    return value.split(',').map(v => v.trim()).filter(Boolean);
  }
  return [];
};

const normalizeImageUrls = (value) => {
  const list = normalizeList(value);
  return list.filter(url => /^https?:\/\//i.test(url));
};

export const buildWebsiteProductPayload = (product) => {
  const nameParts = [product.base_name, product.color, product.size].map(v => (v || '').trim()).filter(Boolean);
  const name = nameParts.join(' ').trim() || product.base_name || 'Product';
  const imageUrls = normalizeImageUrls(product.image_urls || product.image_url || '');
  const sizes = normalizeList(product.sizes || product.size || '');
  const colors = normalizeList(product.colors || product.color || '');

  return {
    name,
    category: (product.category || 'Other').trim() || 'Other',
    price: Number(product.selling_price || 0),
    mrp: product.mrp === '' || product.mrp === null || product.mrp === undefined ? null : Number(product.mrp),
    sizes,
    colors,
    description: (product.description || '').trim() || null,
    image_url: imageUrls[0] || null,
    image_urls: imageUrls,
  };
};

export const fetchWebsiteCategories = async () => {
  const { data, error } = await websiteSupabase
    .from('categories')
    .select('id,name')
    .order('name', { ascending: true });
  if (error) throw error;
  return data || [];
};

export const ensureWebsiteCategory = async (categoryName) => {
  const name = (categoryName || '').trim();
  if (!name) return;
  const { data: existing, error: findError } = await websiteSupabase
    .from('categories')
    .select('id,name')
    .ilike('name', name)
    .limit(1);
  if (findError) throw findError;
  if (existing && existing.length > 0) return existing[0];

  const { data, error } = await websiteSupabase
    .from('categories')
    .insert({ name })
    .select()
    .single();
  // If duplicate/race, ignore
  if (error) {
    const msg = String(error.message || '').toLowerCase();
    if (msg.includes('duplicate') || msg.includes('unique')) return;
    throw error;
  }
  return data;
};

export const upsertWebsiteProduct = async (product) => {
  const payload = buildWebsiteProductPayload(product);
  await ensureWebsiteCategory(payload.category);

  if (product.website_product_id) {
    const { data, error } = await websiteSupabase
      .from('products')
      .update(payload)
      .eq('id', product.website_product_id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  const { data, error } = await websiteSupabase
    .from('products')
    .insert(payload)
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const deleteWebsiteProduct = async (websiteProductId) => {
  if (!websiteProductId) return;
  const { error } = await websiteSupabase
    .from('products')
    .delete()
    .eq('id', websiteProductId);
  if (error) throw error;
};

export const syncProductToWebsite = async (product, saveWebsiteId) => {
  if (!product.show_on_website) {
    if (product.website_product_id) {
      await deleteWebsiteProduct(product.website_product_id);
      if (saveWebsiteId) await saveWebsiteId(null);
    }
    return { synced: false, removed: !!product.website_product_id };
  }

  const websiteProduct = await upsertWebsiteProduct(product);
  const websiteId = websiteProduct?.id || product.website_product_id || null;
  if (websiteId && websiteId !== product.website_product_id && saveWebsiteId) {
    await saveWebsiteId(websiteId);
  }
  return { synced: true, websiteProductId: websiteId };
};
