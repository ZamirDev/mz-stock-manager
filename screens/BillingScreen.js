import { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Platform } from 'react-native';
import { storage } from '../database/storageAdapter.cloud';
import { showAlert } from '../utils/alerts';
import { generateBillPDF } from '../services/pdfService';
import { sendBillEmail } from '../services/emailService';
import { colors, typography } from '../constants/theme';

export default function BillingScreen({ navigation }) {
  const [products, setProducts] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [showSearch, setShowSearch] = useState(false);
  const [discount, setDiscount] = useState('0');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerBirthday, setCustomerBirthday] = useState('');
  const [customerAnniversary, setCustomerAnniversary] = useState('');
  const [saleType, setSaleType] = useState('In-Shop'); // Default to In-Shop
  const [paymentMethod, setPaymentMethod] = useState('Cash');

  // Load all products
  useEffect(() => {
    loadProducts();
  }, []);

  const loadProducts = async () => {
    try {
      const result = await storage.getProductsWithStock();
      setProducts(result);
    } catch (error) {
      showAlert('Error', error.message);
    }
  };

  // Search filter
  useEffect(() => {
    if (searchQuery.length > 0) {
      const filtered = products.filter(p => 
        p.base_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.color?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.size?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.sku.toLowerCase().includes(searchQuery.toLowerCase())
      );
      setFilteredProducts(filtered);
      setShowSearch(true);
    } else {
      setShowSearch(false);
    }
  }, [searchQuery, products]);

  // Add to cart
  const addToCart = (product) => {
    const existingItem = cart.find(item => item.id === product.id);
    
    if (existingItem) {
      // Increase quantity
      if (existingItem.quantity < product.current_stock) {
        setCart(cart.map(item => 
          item.id === product.id 
            ? { ...item, quantity: item.quantity + 1 }
            : item
        ));
      } else {
        showAlert('Error', `Only ${product.current_stock} pieces in stock!`);
      }
    } else {
      // Add new item to cart
      setCart([...cart, { 
        ...product, 
        quantity: 1,
        subtotal: product.selling_price 
      }]);
    }
    
    setSearchQuery('');
    setShowSearch(false);
  };

  // Remove from cart
  const removeFromCart = (productId) => {
    setCart(cart.filter(item => item.id !== productId));
  };

  // Update quantity
  const updateQuantity = (productId, newQty) => {
    const product = cart.find(item => item.id === productId);
    
    if (newQty <= 0) {
      removeFromCart(productId);
      return;
    }
    
    if (newQty > product.current_stock) {
      showAlert('Error', `Only ${product.current_stock} pieces in stock!`);
      return;
    }

    setCart(cart.map(item => 
      item.id === productId 
        ? { ...item, quantity: newQty, subtotal: item.selling_price * newQty }
        : item
    ));
  };

  // Calculate totals
  const calculateTotals = () => {
    const subtotal = cart.reduce((sum, item) => sum + (item.selling_price * item.quantity), 0);
    const discountPercent = parseFloat(discount) || 0;
    const discountAmount = (subtotal * discountPercent) / 100;
    const total = subtotal - discountAmount;
    
    return { subtotal, discountAmount, discountPercent, total };
  };

  // Create Bill and Deduct Stock
  const createBill = async () => {
    if (cart.length === 0) {
      showAlert('Error', 'Cart is empty!');
      return;
    }

    const { subtotal, discountAmount, total } = calculateTotals();
    const invoiceNo = `INV-${Date.now()}`;

    try {
      // Insert sale
      const saleResult = await storage.insertSale(
        invoiceNo,
        customerPhone,
        customerEmail,
        subtotal,
        discountAmount,
        total,
        `${saleType} - ${paymentMethod}`, // Combines both
        customerBirthday || null,
        customerAnniversary || null
      );

      const saleId = saleResult.lastInsertRowId;

      // Insert sale items and deduct stock
      for (const item of cart) {
        await storage.insertSaleItem(
          saleId,
          item.id,
          item.quantity,
          item.selling_price,
          item.selling_price * item.quantity
        );

        // Deduct stock
        await storage.deductStock(item.id, item.quantity);

        // Best-effort: sync stock status to website (marks unavailable when out of stock)
        try {
          const fresh = await storage.getProductById(item.id);
          const newStock = Math.max(0, (item.current_stock || 0) - item.quantity);
          if (fresh && fresh.show_on_website) {
            const { syncProductToWebsite } = require('../services/websiteCatalogSync');
            await syncProductToWebsite({ ...fresh, current_stock: newStock }, async (websiteProductId) => {
              try { await storage.updateProduct(item.id, { website_product_id: websiteProductId }); } catch (e) {}
            });
          }
        } catch (syncErr) {
          console.log('Website stock sync skipped:', syncErr?.message || syncErr);
        }
      }

      showAlert(
        'Bill Created! ✅', 
        `Invoice: ${invoiceNo}\nTotal: ₹${total.toFixed(2)}\n\nStock has been deducted!${customerEmail ? '\n\nSend bill via email?' : ''}`,
        customerEmail ? [
          { text: 'Send Email', onPress: () => sendBillViaEmail(saleId, invoiceNo) },
          { text: 'Skip', onPress: () => {
            setCart([]);
            setDiscount('0');
            setCustomerPhone('');
            setCustomerEmail('');
            setCustomerBirthday('');
            setCustomerAnniversary('');
            setSaleType('In-Shop');
            loadProducts();
          }}
        ] : [
          { text: 'OK', onPress: () => {
            setCart([]);
            setDiscount('0');
            setCustomerPhone('');
            setCustomerEmail('');
            setCustomerBirthday('');
            setCustomerAnniversary('');
            setSaleType('In-Shop');
            setPaymentMethod('Cash');
            loadProducts();
          }}
        ]
      );

    } catch (error) {
      showAlert('Error', error.message);
    }
  };

  const sendBillViaEmail = async (saleId, invoiceNo) => {
    if (!customerEmail) {
      showAlert('Error', 'Please enter customer email address');
      return;
    }

    try {
      // Get sale items
      const items = await storage.getSaleItems(saleId);
      
      const billData = {
        invoiceNo,
        createdAt: new Date().toISOString(),
        customerPhone,
        customerEmail,
        customerBirthday,
        customerAnniversary,
        totalAmount: subtotal,
        gstAmount: discountAmount,
        grandTotal: total,
        paymentMethod: saleType,
        items
      };

      // Generate PDF
      const pdfBase64 = generateBillPDF(billData);
      
      // Send email
      showAlert('Sending', 'Sending bill via email...');
      
      const result = await sendBillEmail(customerEmail, billData, pdfBase64);
      
      if (result.success) {
        showAlert('Success', `Bill sent to ${customerEmail}!`);
      } else {
        showAlert('Error', `Failed to send email: ${result.error}`);
      }
    } catch (error) {
      showAlert('Error', `Email error: ${error.message}`);
    }
  };

  const { subtotal, discountAmount, discountPercent, total } = calculateTotals();

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.header}>Create Bill</Text>

      {/* Search Bar */}
      <TextInput
        style={styles.searchInput}
        placeholder="Search product by name, color, size..."
        value={searchQuery}
        onChangeText={setSearchQuery}
      />

      
      <View style={styles.customerSection}>
        <Text style={styles.customerTitle}>Customer Info (Optional)</Text>
        
        <TextInput
          style={styles.customerInput}
          placeholder="📱 Phone Number"
          value={customerPhone}
          onChangeText={setCustomerPhone}
          keyboardType="phone-pad"
        />
        
        <TextInput
          style={styles.customerInput}
          placeholder="📧 Email Address"
          value={customerEmail}
          onChangeText={setCustomerEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />

        <Text style={styles.customerFieldLabel}>Birthday (optional)</Text>
        {Platform.OS === 'web' ? (
          <input
            type="date"
            value={customerBirthday}
            onChange={(e) => setCustomerBirthday(e.target.value)}
            style={{ border: '1px solid #D9B8A8', borderRadius: 8, padding: 10, fontSize: 14, marginBottom: 8, width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', background: '#fff' }}
          />
        ) : (
          <TextInput
            style={styles.customerInput}
            placeholder="Birthday (YYYY-MM-DD)"
            value={customerBirthday}
            onChangeText={setCustomerBirthday}
          />
        )}

        <Text style={styles.customerFieldLabel}>Anniversary (optional)</Text>
        {Platform.OS === 'web' ? (
          <input
            type="date"
            value={customerAnniversary}
            onChange={(e) => setCustomerAnniversary(e.target.value)}
            style={{ border: '1px solid #D9B8A8', borderRadius: 8, padding: 10, fontSize: 14, marginBottom: 8, width: '100%', boxSizing: 'border-box', fontFamily: 'inherit', background: '#fff' }}
          />
        ) : (
          <TextInput
            style={styles.customerInput}
            placeholder="Anniversary (YYYY-MM-DD)"
            value={customerAnniversary}
            onChangeText={setCustomerAnniversary}
          />
        )}
        
      </View>
      {/* Sale Type Selection */}
      <View style={styles.saleTypeContainer}>
        <TouchableOpacity 
          style={[
            styles.saleTypeButton, 
            saleType === 'In-Shop' && styles.saleTypeButtonActive
          ]}
          onPress={() => setSaleType('In-Shop')}
        >
          <Text style={[
            styles.saleTypeText,
            saleType === 'In-Shop' && styles.saleTypeTextActive
          ]}>
            🏪 In-Store
          </Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[
            styles.saleTypeButton, 
            saleType === 'Online' && styles.saleTypeButtonActive
          ]}
          onPress={() => setSaleType('Online')}
        >
          <Text style={[
            styles.saleTypeText,
            saleType === 'Online' && styles.saleTypeTextActive
          ]}>
            🌐 Online
          </Text>
        </TouchableOpacity>

      </View>
      {/* Payment Method Selection */}
      <View style={styles.paymentSection}>
        <Text style={styles.customerTitle}>Payment Method</Text>
        
        <View style={styles.saleTypeContainer}>
          <TouchableOpacity 
            style={[
              styles.saleTypeButton, 
              paymentMethod === 'Cash' && styles.saleTypeButtonActive
            ]}
            onPress={() => setPaymentMethod('Cash')}
          >
            <Text style={[
              styles.saleTypeText,
              paymentMethod === 'Cash' && styles.saleTypeTextActive
            ]}>
              💵 Cash
            </Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[
              styles.saleTypeButton, 
              paymentMethod === 'GPay' && styles.saleTypeButtonActive
            ]}
            onPress={() => setPaymentMethod('GPay')}
          >
            <Text style={[
              styles.saleTypeText,
              paymentMethod === 'GPay' && styles.saleTypeTextActive
            ]}>
              📱 GPay
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Search Results */}
      {showSearch && (
        <View style={styles.searchResults}>
          {filteredProducts.length === 0 ? (
            <Text style={styles.emptyText}>No products found</Text>
          ) : (
            filteredProducts.map(item => (
              <TouchableOpacity 
                key={item.id}
                style={styles.searchItem}
                onPress={() => addToCart(item)}
              >
                <Text style={styles.searchItemText}>
                  {item.base_name} {item.color} {item.size}
                </Text>
                <Text style={styles.searchItemPrice}>
                  ₹{item.selling_price} | Stock: {item.current_stock}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </View>
      )}

      {/* Cart */}
      <View style={styles.cartContainer}>
        <Text style={styles.cartHeader}>Cart Items:</Text>
        
        {cart.length === 0 ? (
          <Text style={styles.emptyCart}>Cart is empty. Search and add products above.</Text>
        ) : (
          cart.map(item => (
            <View key={item.id} style={styles.cartItem}>
              <View style={styles.cartItemInfo}>
                <Text style={styles.cartItemName}>
                  {item.base_name} {item.color} {item.size}
                </Text>
                <Text style={styles.cartItemPrice}>₹{item.selling_price} each</Text>
              </View>
              
              <View style={styles.quantityContainer}>
                <TouchableOpacity 
                  style={styles.qtyButton}
                  onPress={() => updateQuantity(item.id, item.quantity - 1)}
                >
                  <Text style={styles.qtyButtonText}>-</Text>
                </TouchableOpacity>
                
                <Text style={styles.quantity}>{item.quantity}</Text>
                
                <TouchableOpacity 
                  style={styles.qtyButton}
                  onPress={() => updateQuantity(item.id, item.quantity + 1)}
                >
                  <Text style={styles.qtyButtonText}>+</Text>
                </TouchableOpacity>
              </View>
              
              <Text style={styles.cartItemTotal}>₹{(item.selling_price * item.quantity).toFixed(2)}</Text>
            </View>
          ))
        )}
      </View>

      {/* Totals */}
      {cart.length > 0 && (
        <View style={styles.totalsContainer}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Subtotal:</Text>
            <Text style={styles.totalValue}>₹{subtotal.toFixed(2)}</Text>
          </View>
          
          <View style={styles.discountRow}>
            <Text style={styles.totalLabel}>Discount (%):</Text>
            <TextInput
              style={styles.discountInput}
              value={discount}
              onChangeText={setDiscount}
              keyboardType="numeric"
              placeholder="0"
            />
          </View>
          
          {discountPercent > 0 && (
            <View style={styles.totalRow}>
              <Text style={styles.discountText}>Discount ({discountPercent}%):</Text>
              <Text style={styles.discountValue}>- ₹{discountAmount.toFixed(2)}</Text>
            </View>
          )}
          
          <View style={[styles.totalRow, styles.grandTotalRow]}>
            <Text style={styles.grandTotalLabel}>Total:</Text>
            <Text style={styles.grandTotalValue}>₹{total.toFixed(2)}</Text>
          </View>
        </View>
      )}

      {/* Buttons */}
      <TouchableOpacity 
        style={[styles.button, cart.length === 0 && styles.buttonDisabled]}
        onPress={createBill}
        disabled={cart.length === 0}
      >
        <Text style={styles.buttonText}>Create Bill & Deduct Stock</Text>
      </TouchableOpacity>

      <TouchableOpacity 
        style={[styles.button, styles.tertiaryButton]} 
        onPress={() => navigation.navigate('ProductList')}
      >
        <Text style={styles.buttonText}>View All Stock</Text>
      </TouchableOpacity>
      <TouchableOpacity 
        style={[styles.button, styles.secondaryButton]} 
        onPress={() => navigation.navigate('AddProduct')}
      >
        <Text style={styles.buttonText}>Add New Product</Text>
      </TouchableOpacity>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    ...(Platform.OS === 'web' ? { height: '100vh' } : {}),
    backgroundColor: colors.background,
    padding: 20,
    maxWidth: 1200,
    alignSelf: 'center',
    width: '100%',
  },
  paymentSection: {
    marginTop: 10,
  },
  header: {
    ...typography.headerLarge,
    marginTop: 20,
    marginBottom: 15,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: colors.milkTea,
    backgroundColor: colors.white,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 10,
  },
  searchResults: {
    maxHeight: 200,
    borderWidth: 1,
    borderColor: colors.milkTea,
    backgroundColor: colors.white,
    borderRadius: 8,
    marginBottom: 10,
  },
  searchItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.lightGray,
  },
  searchItemText: {
    ...typography.headerSmall,
  },
  searchItemPrice: {
    ...typography.body,
    color: colors.sakura,
    marginTop: 4,
  },
  customerSection: {
    backgroundColor: colors.white,
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.milkTea,
  },
  customerTitle: {
    ...typography.headerSmall,
    color: colors.sakura,
    marginBottom: 8,
  },
  customerFieldLabel: {
    fontSize: 12,
    color: colors.darkChocolate,
    marginBottom: 4,
    marginTop: 2,
    fontWeight: '600',
  },
  customerInput: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.milkTea,
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    marginBottom: 8,
  },
  saleTypeContainer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 5,
  },
  saleTypeButton: {
    flex: 1,
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.milkTea,
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  saleTypeButtonActive: {
    backgroundColor: colors.sakura,
    borderColor: colors.sakura,
  },
  saleTypeText: {
    ...typography.body,
    fontWeight: 'bold',
    color: colors.aloewood,
  },
  saleTypeTextActive: {
    color: colors.white,
  },
  cartContainer: {
    flex: 1,
    marginBottom: 10,
  },
  cartHeader: {
    ...typography.headerMedium,
    marginBottom: 10,
  },
  emptyCart: {
    ...typography.body,
    textAlign: 'center',
    color: colors.gray,
    padding: 20,
  },
  cartItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: colors.white,
    borderRadius: 8,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: colors.sakura,
  },
  cartItemInfo: {
    flex: 1,
  },
  cartItemName: {
    ...typography.headerSmall,
  },
  cartItemPrice: {
    ...typography.body,
    color: colors.milkTea,
  },
  quantityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 10,
  },
  qtyButton: {
    width: 30,
    height: 30,
    backgroundColor: colors.sakura,
    borderRadius: 5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  qtyButtonText: {
    color: colors.white,
    fontSize: 18,
    fontWeight: 'bold',
  },
  quantity: {
    ...typography.headerSmall,
    marginHorizontal: 15,
  },
  cartItemTotal: {
    ...typography.headerSmall,
  },
  totalsContainer: {
    backgroundColor: colors.white,
    padding: 15,
    borderRadius: 8,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.milkTea,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  totalLabel: {
    ...typography.body,
  },
  totalValue: {
    ...typography.body,
    fontWeight: '600',
  },
  discountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  discountInput: {
    borderWidth: 1,
    borderColor: colors.sakura,
    backgroundColor: colors.white,
    borderRadius: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    width: 80,
    textAlign: 'right',
    fontSize: 16,
    fontWeight: '600',
  },
  discountText: {
    ...typography.body,
    color: colors.sakura,
  },
  discountValue: {
    ...typography.body,
    fontWeight: '600',
    color: colors.sakura,
  },
  grandTotalRow: {
    borderTopWidth: 2,
    borderTopColor: colors.milkTea,
    paddingTop: 8,
    marginTop: 8,
  },
  grandTotalLabel: {
    ...typography.headerMedium,
  },
  grandTotalValue: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.sakura,
  },
  button: {
    backgroundColor: colors.sakura,
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  buttonDisabled: {
    backgroundColor: colors.gray,
  },
  secondaryButton: {
    backgroundColor: colors.aloewood,
  },
  tertiaryButton: {
    backgroundColor: colors.milkTea,
  },
  buttonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
  emptyText: {
    ...typography.body,
    textAlign: 'center',
    padding: 20,
    color: colors.gray,
  },
});
