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
  // Website should show only the product name (not color/size appended)
  const name = (product.base_name || '').trim() || 'Product';
  const imageUrls = normalizeImageUrls(product.image_urls || product.image_url || '');
  const sizes = normalizeList(product.sizes || product.size || '');
  const colors = normalizeList(product.colors || product.color || '');
  const qty = Number(product.current_stock ?? product.stock_qty ?? 0);

  return {
    name,
    category: (product.category || 'Other').trim() || 'Other',
    subcategory: (product.subcategory || '').trim() || null,
    price: Number(product.selling_price || 0),
    mrp: product.mrp === '' || product.mrp === null || product.mrp === undefined ? null : Number(product.mrp),
    sizes,
    colors,
    description: (product.description || '').trim() || null,
    image_url: imageUrls[0] || null,
    image_urls: imageUrls,
    in_stock: qty > 0,
    stock_qty: Number.isFinite(qty) ? qty : 0,
  };
};

export const uploadWebsiteImage = async (file) => {
  if (!file) throw new Error('No file selected');
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (file.type && !allowed.includes(file.type)) {
    throw new Error('Use JPG, PNG or WebP photos.');
  }
  const maxBytes = 5 * 1024 * 1024;
  if (file.size && file.size > maxBytes) {
    throw new Error(`${file.name || 'Image'} is larger than 5 MB.`);
  }

  const ext = (file.name || 'jpg').split('.').pop().toLowerCase() || 'jpg';
  const rand = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
  const path = `${Date.now()}-${rand}.${ext}`;

  const { error } = await websiteSupabase.storage
    .from('product-images')
    .upload(path, file, { contentType: file.type || 'image/jpeg' });

  if (error) throw error;

  const { data } = websiteSupabase.storage.from('product-images').getPublicUrl(path);
  return data.publicUrl;
};

export const fetchWebsiteCategories = async () => {
  // include parent_name for subcategory support (fallback if column missing)
  let { data, error } = await websiteSupabase
    .from('categories')
    .select('id,name,parent_name')
    .order('name', { ascending: true });
  if (error) {
    const res = await websiteSupabase.from('categories').select('id,name').order('name', { ascending: true });
    data = res.data; error = res.error;
  }
  if (error) throw error;
  return data || [];
};

export const ensureWebsiteCategory = async (categoryName, parentName = null) => {
  const name = (categoryName || '').trim();
  if (!name) return;
  const { data: existing, error: findError } = await websiteSupabase
    .from('categories')
    .select('id,name,parent_name')
    .ilike('name', name)
    .limit(1);
  if (findError) {
    // fallback for schemas without parent_name
    const res = await websiteSupabase.from('categories').select('id,name').ilike('name', name).limit(1);
    if (!res.error && res.data && res.data.length) return res.data[0];
  } else if (existing && existing.length > 0) return existing[0];

  const payload = { name };
  if (parentName) payload.parent_name = parentName;
  let { data, error } = await websiteSupabase
    .from('categories')
    .insert(payload)
    .select()
    .single();
  if (error && String(error.message||'').toLowerCase().includes('parent_name')) {
    const retry = await websiteSupabase.from('categories').insert({ name }).select().single();
    data = retry.data; error = retry.error;
  }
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
  if (payload.subcategory) await ensureWebsiteCategory(payload.subcategory, payload.category);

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
