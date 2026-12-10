import { db } from './db';

export const addCustomerFields = () => {
  try {
    // Check if columns already exist
    const tableInfo = db.getAllSync("PRAGMA table_info(sales)");
    const hasCustomerPhone = tableInfo.some(col => col.name === 'customer_phone');
    const hasCustomerEmail = tableInfo.some(col => col.name === 'customer_email');
    
    if (!hasCustomerPhone) {
      db.execSync('ALTER TABLE sales ADD COLUMN customer_phone TEXT');
      console.log('✅ Added customer_phone column');
    }
    
    if (!hasCustomerEmail) {
      db.execSync('ALTER TABLE sales ADD COLUMN customer_email TEXT');
      console.log('✅ Added customer_email column');
    }
    
    console.log('✅ Customer fields ready');
  } catch (error) {
    console.error('Database update error:', error);
  }
};