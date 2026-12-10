import Dexie from 'dexie';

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

const db = new StockDatabase();

export const storage = {
  init: async () => {
    await db.open();
    console.log('Web database (IndexedDB) ready');
  },

  insertProduct: async (baseName, color, size, sku, purchasePrice, sellingPrice, currentStock) => {
    const id = await db.products.add({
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
    return db.products.orderBy('base_name').toArray();
  },

  getProductsWithStock: async () => {
    return db.products.where('current_stock').above(0).toArray();
  },

  getProduct: async (id) => {
    return db.products.get(id);
  },

  updateProduct: async (id, baseName, color, size, purchasePrice, sellingPrice, currentStock, minStockLevel) => {
    await db.products.update(id, {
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
    const product = await db.products.get(productId);
    if (!product) {
      throw new Error('Product not found');
    }

    await db.products.update(productId, {
      current_stock: product.current_stock - quantity
    });
  },

  deleteProduct: async (id) => {
    await db.products.delete(id);
  },

  insertSale: async (invoiceNo, customerPhone, customerEmail, totalAmount, discountAmount, grandTotal, saleType) => {
    const id = await db.sales.add({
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
    await db.sale_items.add({
      sale_id: saleId,
      product_id: productId,
      quantity,
      unit_price: unitPrice,
      subtotal
    });
  },

  getAllSales: async () => {
    const sales = await db.sales.toArray();
    return sales.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  getSaleItems: async (saleId) => {
    const items = await db.sale_items.where('sale_id').equals(saleId).toArray();

    return Promise.all(items.map(async (item) => {
      const product = await db.products.get(item.product_id);

      return {
        ...item,
        base_name: product?.base_name || '',
        color: product?.color || '',
        size: product?.size || ''
      };
    }));
  }
};
