import { Platform } from 'react-native';
import { db as sqliteDb } from './db';
import Dexie from 'dexie';

// Web database (IndexedDB via Dexie)
class StockDatabase extends Dexie {
  constructor() {
    super('StockManager');
    this.version(1).stores({
      products: '++id, base_name, color, size, sku, purchase_price, selling_price, current_stock, min_stock_level, gst_rate, created_at',
      sales: '++id, invoice_no, customer_name, customer_phone, customer_email, total_amount, gst_amount, grand_total, payment_method, created_at',
      sale_items: '++id, sale_id, product_id, quantity, unit_price, subtotal'
    });
    this.products = this.table('products');
    this.sales = this.table('sales');
    this.sale_items = this.table('sale_items');
  }
}

const webDb = Platform.OS === 'web' ? new StockDatabase() : null;

// Universal database adapter
export const storage = {
  // Run SQL query (mobile) or equivalent (web)
  runSync: (sql, params = []) => {
    if (Platform.OS === 'web') {
      // Parse SQL and execute on IndexedDB
      return executeWebQuery(sql, params);
    } else {
      return sqliteDb.runSync(sql, params);
    }
  },

  getAllSync: (sql, params = []) => {
    if (Platform.OS === 'web') {
      return executeWebQueryAll(sql, params);
    } else {
      return sqliteDb.getAllSync(sql, params);
    }
  },

  getFirstSync: (sql, params = []) => {
    if (Platform.OS === 'web') {
      return executeWebQueryFirst(sql, params);
    } else {
      return sqliteDb.getFirstSync(sql, params);
    }
  },

  execSync: (sql) => {
    if (Platform.OS === 'web') {
      // Web: already initialized via Dexie schema
      console.log('Web DB initialized');
    } else {
      return sqliteDb.execSync(sql);
    }
  }
};

// Web query executor (converts SQL to IndexedDB operations)
async function executeWebQuery(sql, params) {
  const sqlLower = sql.toLowerCase().trim();
  
  if (sqlLower.startsWith('insert into products')) {
    const [baseName, color, size, sku, purchasePrice, sellingPrice, currentStock] = params;
    const id = await webDb.products.add({
      base_name: baseName,
      color,
      size,
      sku,
      purchase_price: purchasePrice,
      selling_price: sellingPrice,
      current_stock: currentStock,
      min_stock_level: 5,
      gst_rate: 5.0,
      created_at: new Date().toISOString()
    });
    return { lastInsertRowId: id };
  }
  
  if (sqlLower.startsWith('insert into sales')) {
    const [invoiceNo, customerName, customerPhone, customerEmail, totalAmount, gstAmount, grandTotal, paymentMethod] = params;
    const id = await webDb.sales.add({
      invoice_no: invoiceNo,
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_email: customerEmail,
      total_amount: totalAmount,
      gst_amount: gstAmount,
      grand_total: grandTotal,
      payment_method: paymentMethod,
      created_at: new Date().toISOString()
    });
    return { lastInsertRowId: id };
  }

  if (sqlLower.startsWith('insert into sale_items')) {
    const [saleId, productId, quantity, unitPrice, subtotal] = params;
    await webDb.sale_items.add({
      sale_id: saleId,
      product_id: productId,
      quantity,
      unit_price: unitPrice,
      subtotal
    });
    return {};
  }

  if (sqlLower.startsWith('update products')) {
    if (sqlLower.includes('current_stock = current_stock -')) {
      // Stock deduction
      const productId = params[1];
      const quantity = params[0];
      const product = await webDb.products.get(productId);
      await webDb.products.update(productId, {
        current_stock: product.current_stock - quantity
      });
    } else {
      // Full update
      const [baseName, color, size, purchasePrice, sellingPrice, currentStock, minStockLevel, productId] = params;
      await webDb.products.update(productId, {
        base_name: baseName,
        color,
        size,
        purchase_price: purchasePrice,
        selling_price: sellingPrice,
        current_stock: currentStock,
        min_stock_level: minStockLevel
      });
    }
    return {};
  }

  if (sqlLower.startsWith('delete from products')) {
    const productId = params[0];
    await webDb.products.delete(productId);
    return {};
  }

  return {};
}

async function executeWebQueryAll(sql, params) {
  const sqlLower = sql.toLowerCase().trim();

  if (sqlLower.includes('from products')) {
    if (sqlLower.includes('where current_stock > 0')) {
      return await webDb.products.where('current_stock').above(0).toArray();
    }
    if (sqlLower.includes('where id = ?')) {
      const result = await webDb.products.get(params[0]);
      return result ? [result] : [];
    }
    return await webDb.products.toArray();
  }

  if (sqlLower.includes('from sales')) {
    return await webDb.sales.reverse().toArray();
  }

  if (sqlLower.includes('from sale_items')) {
    const saleId = params[0];
    const items = await webDb.sale_items.where('sale_id').equals(saleId).toArray();
    
    // Join with products
    const enriched = await Promise.all(items.map(async (item) => {
      const product = await webDb.products.get(item.product_id);
      return {
        ...item,
        base_name: product?.base_name,
        color: product?.color,
        size: product?.size
      };
    }));
    
    return enriched;
  }

  return [];
}

async function executeWebQueryFirst(sql, params) {
  const results = await executeWebQueryAll(sql, params);
  return results.length > 0 ? results[0] : null;
}