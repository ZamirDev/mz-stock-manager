import { supabase } from './supabase';

const WEBSITE_FIELDS = [
  'category', 'subcategory', 'mrp', 'description', 'image_url', 'image_urls', 'sizes', 'colors',
  'variants', 'show_on_website', 'website_product_id'
];

const LOCAL_WEB_FIELDS_KEY = 'mz_stock_webfields_v1';
function canUseLocalStorage() {
  try { return typeof localStorage !== 'undefined' && !!localStorage; } catch { return false; }
}
function readLocalWebFields() {
  if (!canUseLocalStorage()) return {};
  try { return JSON.parse(localStorage.getItem(LOCAL_WEB_FIELDS_KEY) || '{}') || {}; } catch { return {}; }
}
function writeLocalWebFields(map) {
  if (!canUseLocalStorage()) return;
  try { localStorage.setItem(LOCAL_WEB_FIELDS_KEY, JSON.stringify(map || {})); } catch {}
}
function mergeLocalWebFields(product) {
  if (!product || !product.id) return product;
  const map = readLocalWebFields();
  const extra = map[String(product.id)];
  if (!extra) return product;
  const merged = { ...product };
  for (const k of WEBSITE_FIELDS) {
    const v = product[k];
    const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
    if (empty && extra[k] !== undefined && extra[k] !== null && !(Array.isArray(extra[k]) && extra[k].length === 0) && extra[k] !== '') {
      merged[k] = extra[k];
    }
  }
  return merged;
}
function cacheLocalWebFields(id, obj) {
  if (!id || !obj) return;
  const map = readLocalWebFields();
  const prev = map[String(id)] || {};
  const next = { ...prev };
  for (const k of WEBSITE_FIELDS) {
    if (obj[k] !== undefined) next[k] = obj[k];
  }
  map[String(id)] = next;
  writeLocalWebFields(map);
}

const pickWebsiteFields = (p = {}) => {
  const out = {};
  for (const k of WEBSITE_FIELDS) {
    if (p[k] !== undefined) out[k] = p[k];
  }
  if (out.image_urls !== undefined && typeof out.image_urls === 'string') {
    out.image_urls = out.image_urls.split(',').map(s => s.trim()).filter(Boolean);
  }
  if (out.sizes !== undefined && typeof out.sizes === 'string') {
    out.sizes = out.sizes.split(',').map(s => s.trim()).filter(Boolean);
  }
  if (out.colors !== undefined && typeof out.colors === 'string') {
    out.colors = out.colors.split(',').map(s => s.trim()).filter(Boolean);
  }
  if (out.mrp === '' ) out.mrp = null;
  if (typeof out.variants === 'string') {
    try { out.variants = JSON.parse(out.variants); } catch { out.variants = []; }
  }
  if (out.show_on_website !== undefined) out.show_on_website = !!out.show_on_website;
  // Don't send undefined values
  Object.keys(out).forEach(k => out[k] === undefined && delete out[k]);
  return out;
};

const isMissingColumnError = (error) => {
  const msg = String(error?.message || '').toLowerCase();
  return msg.includes('column') && (msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('could not find'));
};

const stripWebsiteFields = (obj) => {
  const clean = { ...obj };
  for (const k of WEBSITE_FIELDS) delete clean[k];
  return clean;
};

const runWithSchemaFallback = async (run) => {
  const { data, error } = await run(false);
  if (!error) return { data, error: null };
  if (isMissingColumnError(error)) {
    const retry = await run(true);
    return retry;
  }
  return { data, error };
};

export const storage = {
  init: async () => {
    console.log('Cloud storage (Supabase) ready');
  },

  // Supports positional args (legacy) or a single object as first arg.
  insertProduct: async (baseName, color, size, sku, purchasePrice, sellingPrice, currentStock, extra = {}) => {
    let payload;
    if (typeof baseName === 'object' && baseName !== null) {
      const p = baseName;
      payload = {
        base_name: p.base_name,
        color: p.color || '',
        size: p.size || '',
        sku: p.sku,
        purchase_price: p.purchase_price || 0,
        selling_price: p.selling_price,
        current_stock: p.current_stock || 0,
        min_stock_level: p.min_stock_level ?? 5,
        gst_rate: p.gst_rate ?? 5.0,
        ...pickWebsiteFields(p),
      };
    } else {
      payload = {
        base_name: baseName,
        color: color || '',
        size: size || '',
        sku,
        purchase_price: purchasePrice || 0,
        selling_price: sellingPrice,
        current_stock: currentStock || 0,
        min_stock_level: 5,
        gst_rate: 5.0,
        ...pickWebsiteFields(extra),
      };
    }

    const { data, error } = await runWithSchemaFallback(async (strip) => {
      const body = strip ? stripWebsiteFields(payload) : payload;
      return await supabase.from('stock_products').insert(body).select().single();
    });

    if (error) throw error;
    if (data?.id) cacheLocalWebFields(data.id, data);
    return { lastInsertRowId: data.id, data };
  },

  getAllProducts: async () => {
    const { data, error } = await supabase
      .from('stock_products')
      .select('*')
      .order('base_name', { ascending: true });

    if (error) throw error;
    return (data || []).map(mergeLocalWebFields);
  },

  getProductsWithStock: async () => {
    const { data, error } = await supabase
      .from('stock_products')
      .select('*')
      .gt('current_stock', 0)
      .order('base_name', { ascending: true });

    if (error) throw error;
    return (data || []).map(mergeLocalWebFields);
  },

  getProduct: async (id) => {
    const { data, error } = await supabase
      .from('stock_products')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw error;
    return mergeLocalWebFields(data);
  },

  // Supports positional (legacy) or (id, updatesObject)
  updateProduct: async (id, baseName, color, size, purchasePrice, sellingPrice, currentStock, minStockLevel, extra = {}) => {
    let updates;
    if (typeof baseName === 'object' && baseName !== null) {
      const p = { ...baseName };
      delete p.id;
      delete p.created_at;
      updates = { ...p, ...pickWebsiteFields(p), updated_at: new Date().toISOString() };
    } else {
      updates = {
        base_name: baseName,
        color,
        size,
        purchase_price: purchasePrice,
        selling_price: sellingPrice,
        current_stock: currentStock,
        min_stock_level: minStockLevel,
        updated_at: new Date().toISOString(),
        ...pickWebsiteFields(extra),
      };
    }

    const { data, error } = await runWithSchemaFallback(async (strip) => {
      const body = strip ? stripWebsiteFields(updates) : updates;
      return await supabase.from('stock_products').update(body).eq('id', id).select().single();
    });

    if (error) throw error;
    const merged = { ...(data || {}), ...updates };
    if (data?.id) cacheLocalWebFields(data.id, merged);
    return mergeLocalWebFields(merged);
  },

  deductStock: async (productId, quantity) => {
    const { data: product, error: fetchError } = await supabase
      .from('stock_products')
      .select('current_stock')
      .eq('id', productId)
      .single();

    if (fetchError) throw fetchError;

    const { error: updateError } = await supabase
      .from('stock_products')
      .update({
        current_stock: product.current_stock - quantity,
        updated_at: new Date().toISOString()
      })
      .eq('id', productId);

    if (updateError) throw updateError;
  },

  deleteProduct: async (id) => {
    const { error } = await supabase
      .from('stock_products')
      .delete()
      .eq('id', id);

    if (error) throw error;
  },

  // Sales
  insertSale: async (invoiceNo, customerPhone, customerEmail, totalAmount, discountAmount, grandTotal, saleType, customerBirthday = null, customerAnniversary = null) => {
    const payload = {
      invoice_no: invoiceNo,
      customer_name: customerPhone ? 'Customer' : null,
      customer_phone: customerPhone || null,
      customer_email: customerEmail || null,
      total_amount: totalAmount,
      gst_amount: discountAmount,
      grand_total: grandTotal,
      payment_method: saleType,
      customer_birthday: customerBirthday || null,
      customer_anniversary: customerAnniversary || null,
    };
    let { data, error } = await supabase
      .from('sales')
      .insert(payload)
      .select()
      .single();

    // Fallback if birthday/anniversary columns don't exist yet
    if (error && String(error.message || '').toLowerCase().includes('column')) {
      const { customer_birthday, customer_anniversary, ...base } = payload;
      const retry = await supabase.from('sales').insert(base).select().single();
      data = retry.data; error = retry.error;
    }

    if (error) throw error;
    return { lastInsertRowId: data.id };
  },

  insertSaleItem: async (saleId, productId, quantity, unitPrice, subtotal) => {
    const { error } = await supabase
      .from('sale_items')
      .insert({
        sale_id: saleId,
        product_id: productId,
        quantity,
        unit_price: unitPrice,
        subtotal
      });

    if (error) throw error;
  },

  getAllSales: async () => {
    const { data, error } = await supabase
      .from('sales')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  },

  getSaleItems: async (saleId) => {
    const { data: items, error: itemsError } = await supabase
      .from('sale_items')
      .select('*')
      .eq('sale_id', saleId);

    if (itemsError) throw itemsError;

    const productIds = [...new Set((items || []).map(item => item.product_id).filter(Boolean))];
    let productsById = new Map();

    if (productIds.length > 0) {
      const { data: products, error: productsError } = await supabase
        .from('stock_products')
        .select('id, base_name, color, size')
        .in('id', productIds);

      if (productsError) throw productsError;
      productsById = new Map((products || []).map(product => [String(product.id), product]));
    }

    return (items || []).map(item => {
      const product = productsById.get(String(item.product_id));
      return {
        ...item,
        base_name: product?.base_name || 'Deleted product',
        color: product?.color || '',
        size: product?.size || ''
      };
    });
  }
};
