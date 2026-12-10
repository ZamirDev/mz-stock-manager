import { Platform } from 'react-native';

let storage;

if (Platform.OS === 'web') {
  // Web implementation
  const Dexie = require('dexie').default;
  
  class StockDatabase extends Dexie {
    constructor() {
      super('StockManager');
      this.version(1).stores({
        products: '++id, &sku, base_name, color, size, current_stock',
        sales: '++id, &invoice_no, created_at',
        sale_items: '++id, sale_id, product_id'
      });
    }
  }
  
  const webDb = new StockDatabase();
  
  // Web storage implementation
  storage = {
    init: async () => {
      console.log('✅ Web database (IndexedDB) ready');
    },

    insertProduct: async (baseName, color, size, sku, purchasePrice, sellingPrice, currentStock) => {
      const id = await webDb.products.add({
        base_name: baseName,
        color: color || '',
        size: size || '',
        sku,
        purchase_price: purchasePrice || 0,
        selling_price: sellingPrice,
        current_stock: currentStock || 0,
        min_stock_level: 5,
        gst_rate: 5.0,
        created_at: new Date().toISOString()
      });
      return { lastInsertRowId: id };
    },

    getAllProducts: async () => {
      return await webDb.products.toArray();
    },

    getProductsWithStock: async () => {
      return await webDb.products.where('current_stock').above(0).toArray();
    },

    getProduct: async (id) => {
      return await webDb.products.get(id);
    },

    updateProduct: async (id, baseName, color, size, purchasePrice, sellingPrice, currentStock, minStockLevel) => {
      await webDb.products.update(id, {
        base_name: baseName,
        color,
        size,
        purchase_price: purchasePrice,
        selling_price: sellingPrice,
        current_stock: currentStock,
        min_stock_level: minStockLevel
      });
    },

    deductStock: async (productId, quantity) => {
      const product = await webDb.products.get(productId);
      await webDb.products.update(productId, {
        current_stock: product.current_stock - quantity
      });
    },

    deleteProduct: async (id) => {
      await webDb.products.delete(id);
    },

    insertSale: async (invoiceNo, customerPhone, customerEmail, totalAmount, discountAmount, grandTotal, saleType) => {
      const id = await webDb.sales.add({
        invoice_no: invoiceNo,
        customer_name: customerPhone ? 'Customer' : null,
        customer_phone: customerPhone,
        customer_email: customerEmail,
        total_amount: totalAmount,
        gst_amount: discountAmount,
        grand_total: grandTotal,
        payment_method: saleType,
        created_at: new Date().toISOString()
      });
      return { lastInsertRowId: id };
    },

    insertSaleItem: async (saleId, productId, quantity, unitPrice, subtotal) => {
      await webDb.sale_items.add({
        sale_id: saleId,
        product_id: productId,
        quantity,
        unit_price: unitPrice,
        subtotal
      });
    },

    getAllSales: async () => {
      const sales = await webDb.sales.toArray();
      return sales.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    },

    getSaleItems: async (saleId) => {
      const items = await webDb.sale_items.where('sale_id').equals(saleId).toArray();
      const enriched = await Promise.all(items.map(async (item) => {
        const product = await webDb.products.get(item.product_id);
        return {
          ...item,
          base_name: product?.base_name || '',
          color: product?.color || '',
          size: product?.size || ''
        };
      }));
      return enriched;
    }
  };

} else {
  // Mobile (SQLite) - NO DIRECT IMPORT
  // We'll dynamically load db only when needed
  
  let db;
  let initDatabase;
  
  const getDbModule = () => {
    if (!db) {
      // Dynamic import to avoid bundler issues
      const dbModule = require('./db');
      db = dbModule.db;
      initDatabase = dbModule.initDatabase;
    }
    return { db, initDatabase };
  };
  
  storage = {
    init: () => {
      const { initDatabase } = getDbModule();
      return Promise.resolve(initDatabase());
    },

    insertProduct: (baseName, color, size, sku, purchasePrice, sellingPrice, currentStock) => {
      const { db } = getDbModule();
      return Promise.resolve(
        db.runSync(
          'INSERT INTO products (base_name, color, size, sku, purchase_price, selling_price, current_stock) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [baseName, color, size, sku, purchasePrice, sellingPrice, currentStock]
        )
      );
    },

    getAllProducts: () => {
      const { db } = getDbModule();
      return Promise.resolve(
        db.getAllSync('SELECT * FROM products ORDER BY base_name, color, size')
      );
    },

    getProductsWithStock: () => {
      const { db } = getDbModule();
      return Promise.resolve(
        db.getAllSync('SELECT * FROM products WHERE current_stock > 0')
      );
    },

    getProduct: (id) => {
      const { db } = getDbModule();
      return Promise.resolve(
        db.getFirstSync('SELECT * FROM products WHERE id = ?', [id])
      );
    },

    updateProduct: (id, baseName, color, size, purchasePrice, sellingPrice, currentStock, minStockLevel) => {
      const { db } = getDbModule();
      return Promise.resolve(
        db.runSync(
          'UPDATE products SET base_name = ?, color = ?, size = ?, purchase_price = ?, selling_price = ?, current_stock = ?, min_stock_level = ? WHERE id = ?',
          [baseName, color, size, purchasePrice, sellingPrice, currentStock, minStockLevel, id]
        )
      );
    },

    deductStock: (productId, quantity) => {
      const { db } = getDbModule();
      return Promise.resolve(
        db.runSync('UPDATE products SET current_stock = current_stock - ? WHERE id = ?', [quantity, productId])
      );
    },

    deleteProduct: (id) => {
      const { db } = getDbModule();
      return Promise.resolve(
        db.runSync('DELETE FROM products WHERE id = ?', [id])
      );
    },

    insertSale: (invoiceNo, customerPhone, customerEmail, totalAmount, discountAmount, grandTotal, saleType) => {
      const { db } = getDbModule();
      return Promise.resolve(
        db.runSync(
          'INSERT INTO sales (invoice_no, customer_name, customer_phone, customer_email, total_amount, gst_amount, grand_total, payment_method) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [invoiceNo, customerPhone ? 'Customer' : null, customerPhone, customerEmail, totalAmount, discountAmount, grandTotal, saleType]
        )
      );
    },

    insertSaleItem: (saleId, productId, quantity, unitPrice, subtotal) => {
      const { db } = getDbModule();
      return Promise.resolve(
        db.runSync(
          'INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?)',
          [saleId, productId, quantity, unitPrice, subtotal]
        )
      );
    },

    getAllSales: () => {
      const { db } = getDbModule();
      return Promise.resolve(
        db.getAllSync('SELECT * FROM sales ORDER BY created_at DESC')
      );
    },

    getSaleItems: (saleId) => {
      const { db } = getDbModule();
      return Promise.resolve(
        db.getAllSync(
          'SELECT si.*, p.base_name, p.color, p.size FROM sale_items si JOIN products p ON si.product_id = p.id WHERE si.sale_id = ?',
          [saleId]
        )
      );
    }
  };
}

export { storage };