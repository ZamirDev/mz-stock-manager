import { useState, useEffect } from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { storage } from '../database/storageAdapter.cloud';
import { colors, typography } from '../constants/theme';

export default function SalesHistory({ navigation }) {
  const [sales, setSales] = useState([]);
  const [selectedSale, setSelectedSale] = useState(null);

  useEffect(() => {
    loadSales();
  }, []);

  const loadSales = async () => {
    try {
      const result = await storage.getAllSales();
      setSales(result);
    } catch (error) {
      console.error('Error loading sales:', error);
    }
  };

  const loadSaleItems = async (saleId) => {
    try {
      const items = await storage.getSaleItems(saleId);
      return items;
    } catch (error) {
      console.error('Error loading sale items:', error);
      return [];
    }
  };

  const viewSaleDetails = async (sale) => {
    const items = await loadSaleItems(sale.id);
    setSelectedSale({ ...sale, items });
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const renderSale = ({ item }) => (
    <TouchableOpacity 
      style={styles.saleCard}
      onPress={() => viewSaleDetails(item)}
    >
      <View style={styles.saleHeader}>
        <Text style={styles.invoiceNo}>{item.invoice_no}</Text>
        <Text style={styles.amount}>₹{item.grand_total.toFixed(2)}</Text>
      </View>
      
      <Text style={styles.date}>{formatDate(item.created_at)}</Text>
      
      {item.customer_phone && (
        <View style={styles.customerInfo}>
          <Text style={styles.customerLabel}>📱 {item.customer_phone}</Text>
        </View>
      )}
      
      {item.customer_email && (
        <View style={styles.customerInfo}>
          <Text style={styles.customerLabel}>📧 {item.customer_email}</Text>
        </View>
      )}
      {(item.customer_birthday || item.customer_anniversary) && (
        <View style={styles.customerInfo}>
          <Text style={styles.customerLabel}>
            {item.customer_birthday ? `🎂 ${item.customer_birthday}` : ''}{item.customer_birthday && item.customer_anniversary ? '  ' : ''}{item.customer_anniversary ? `💍 ${item.customer_anniversary}` : ''}
          </Text>
        </View>
      )}
      <View style={styles.saleTypeRow}>
        <View style={styles.saleTypeTag}>
          <Text style={styles.saleTypeText}>
            {item.payment_method.startsWith('Online') ? '🌐 Online' : '🏪 In-Shop'}
          </Text>
        </View>
        <View style={[styles.saleTypeTag, styles.paymentTag]}>
          <Text style={styles.saleTypeText}>
            {item.payment_method.includes('GPay') ? '📱 GPay' : '💵 Cash'}
          </Text>
        </View>
      </View>
      <Text style={styles.viewDetails}>Tap to view details →</Text>
    </TouchableOpacity>
  );

  if (selectedSale) {
    return (
      <ScrollView style={styles.container}>
        <View style={styles.detailsHeader}>
          <TouchableOpacity 
            style={styles.backButton}
            onPress={() => setSelectedSale(null)}
          >
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.detailsTitle}>Bill Details</Text>
        </View>

        <View style={styles.detailsCard}>
          <Text style={styles.detailInvoice}>{selectedSale.invoice_no}</Text>
          <Text style={styles.detailDate}>{formatDate(selectedSale.created_at)}</Text>
          
          {selectedSale.customer_phone && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Phone:</Text>
              <Text style={styles.detailValue}>{selectedSale.customer_phone}</Text>
            </View>
          )}
          
          {selectedSale.customer_email && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Email:</Text>
              <Text style={styles.detailValue}>{selectedSale.customer_email}</Text>
            </View>
          )}
          {selectedSale.customer_birthday && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Birthday:</Text>
              <Text style={styles.detailValue}>{String(selectedSale.customer_birthday).slice(0,10)}</Text>
            </View>
          )}
          {selectedSale.customer_anniversary && (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Anniversary:</Text>
              <Text style={styles.detailValue}>{String(selectedSale.customer_anniversary).slice(0,10)}</Text>
            </View>
          )}
          
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Type:</Text>
            <Text style={styles.detailValue}>
              {selectedSale.payment_method.startsWith('Online') ? '🌐 Online' : '🏪 In-Shop'}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Payment:</Text>
            <Text style={styles.detailValue}>
              {selectedSale.payment_method.includes('GPay') ? '📱 GPay' : '💵 Cash'}
            </Text>
          </View>
        </View>

        <View style={styles.itemsSection}>
          <Text style={styles.sectionTitle}>Items Purchased</Text>
          
          {selectedSale.items.map((item, index) => (
            <View key={index} style={styles.itemCard}>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>
                  {item.base_name} {item.color} {item.size}
                </Text>
                <Text style={styles.itemQty}>Qty: {item.quantity}</Text>
              </View>
              <Text style={styles.itemPrice}>₹{item.subtotal.toFixed(2)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.totalsSection}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Subtotal:</Text>
            <Text style={styles.totalValue}>₹{selectedSale.total_amount.toFixed(2)}</Text>
          </View>
          
          {selectedSale.gst_amount > 0 && (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Discount:</Text>
              <Text style={styles.discountValue}>- ₹{selectedSale.gst_amount.toFixed(2)}</Text>
            </View>
          )}
          
          <View style={[styles.totalRow, styles.grandTotalRow]}>
            <Text style={styles.grandTotalLabel}>Total Paid:</Text>
            <Text style={styles.grandTotalValue}>₹{selectedSale.grand_total.toFixed(2)}</Text>
          </View>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Sales History</Text>
        <Text style={styles.headerSubtitle}>Total: {sales.length} bills</Text>
      </View>

      <FlatList
        data={sales}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderSale}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📄</Text>
            <Text style={styles.emptyText}>No sales yet</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    ...(Platform.OS === 'web' ? { height: '100vh' } : {}),
    backgroundColor: colors.background,
  },
  header: {
    backgroundColor: colors.darkChocolate,
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.milkTea,
  },
  headerTitle: {
    ...typography.headerLarge,
    color: colors.white,
  },
  headerSubtitle: {
    ...typography.bodySmall,
    color: colors.mistyRose,
    marginTop: 4,
  },
  saleCard: {
    backgroundColor: colors.white,
    margin: 10,
    padding: 15,
    borderRadius: 10,
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderLeftWidth: 4,
    borderLeftColor: colors.sakura,
  },
  saleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  invoiceNo: {
    ...typography.headerSmall,
    color: colors.sakura,
  },
  amount: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.aloewood,
  },
  date: {
    ...typography.bodySmall,
    marginBottom: 8,
  },
  customerInfo: {
    marginTop: 5,
  },
  customerLabel: {
    ...typography.body,
  },
  saleTypeRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  saleTypeTag: {
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: colors.sakura,
  },
  paymentTag: {
    borderColor: colors.aloewood,
  },
  saleTypeText: {
    ...typography.bodySmall,
    fontWeight: 'bold',
    color: colors.sakura,
  },
  viewDetails: {
    ...typography.bodySmall,
    color: colors.sakura,
    marginTop: 10,
    fontStyle: 'italic',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 15,
  },
  emptyText: {
    ...typography.body,
    color: colors.gray,
  },
  detailsHeader: {
    backgroundColor: colors.darkChocolate,
    padding: 20,
    paddingTop: 30,
  },
  backButton: {
    marginBottom: 10,
  },
  backButtonText: {
    color: colors.mistyRose,
    fontSize: 16,
  },
  detailsTitle: {
    ...typography.headerLarge,
    color: colors.white,
  },
  detailsCard: {
    backgroundColor: colors.white,
    margin: 15,
    padding: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.milkTea,
  },
  detailInvoice: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.sakura,
    marginBottom: 5,
  },
  detailDate: {
    ...typography.body,
    marginBottom: 15,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  detailLabel: {
    ...typography.body,
  },
  detailValue: {
    ...typography.body,
    fontWeight: '600',
  },
  itemsSection: {
    margin: 15,
  },
  itemCard: {
    backgroundColor: colors.white,
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderLeftWidth: 3,
    borderLeftColor: colors.sakura,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    ...typography.headerSmall,
    marginBottom: 4,
  },
  itemQty: {
    ...typography.body,
  },
  itemPrice: {
    ...typography.headerSmall,
    color: colors.sakura,
  },
  totalsSection: {
    backgroundColor: colors.white,
    margin: 15,
    padding: 15,
    borderRadius: 10,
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
});