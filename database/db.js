import { Platform } from 'react-native';

let db, initDatabase;

if (Platform.OS !== 'web') {
  // Dynamically require expo-sqlite only on mobile
  const SQLite = require('expo-sqlite');
  
  db = SQLite.openDatabaseSync('stockManager.db');

  initDatabase = () => {
    try {
      db.execSync(`
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS products (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          base_name TEXT NOT NULL,
          color TEXT,
          size TEXT,
          sku TEXT UNIQUE NOT NULL,
          purchase_price REAL DEFAULT 0,
          selling_price REAL NOT NULL,
          current_stock INTEGER DEFAULT 0,
          min_stock_level INTEGER DEFAULT 5,
          gst_rate REAL DEFAULT 5.0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS sales (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          invoice_no TEXT UNIQUE NOT NULL,
          customer_name TEXT,
          customer_phone TEXT,
          customer_email TEXT,
          total_amount REAL NOT NULL,
          gst_amount REAL NOT NULL,
          grand_total REAL NOT NULL,
          payment_method TEXT DEFAULT 'Cash',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS sale_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          sale_id INTEGER NOT NULL,
          product_id INTEGER NOT NULL,
          quantity INTEGER NOT NULL,
          unit_price REAL NOT NULL,
          subtotal REAL NOT NULL,
          FOREIGN KEY (sale_id) REFERENCES sales(id),
          FOREIGN KEY (product_id) REFERENCES products(id)
        );
      `);
      
      try {
        db.execSync('ALTER TABLE sales ADD COLUMN customer_phone TEXT');
      } catch (e) {}

      try {
        db.execSync('ALTER TABLE sales ADD COLUMN customer_email TEXT');
      } catch (e) {}
      
      console.log('✅ Database initialized');
    } catch (error) {
      console.error('❌ Database error:', error);
    }
  };
}

export { initDatabase, db };