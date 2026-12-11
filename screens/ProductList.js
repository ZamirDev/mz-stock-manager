import { useCallback, useState } from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { storage } from '../database/storageAdapter.cloud';
import { colors, typography } from '../constants/theme';

export default function ProductList({ navigation }) {
  const [products, setProducts] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadProducts = useCallback(async () => {
    try {
      const result = await storage.getAllProducts();
      setProducts(result);
    } catch (error) {
      console.error('Error loading products:', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadProducts();
    }, [loadProducts])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await loadProducts();
    } finally {
      setRefreshing(false);
    }
  };

  const renderProduct = ({ item }) => {
    const isLowStock = item.current_stock <= item.min_stock_level;
    const isOutOfStock = item.current_stock === 0;

    return (
      <TouchableOpacity 
        style={[
            styles.productCard,
            isOutOfStock && styles.outOfStock
        ]}
        onPress={() => navigation.navigate('EditProduct', { productId: item.id })}
        >
        <View style={styles.productInfo}>
          <Text style={styles.productName}>
            {item.base_name} {item.color} {item.size}
          </Text>
          <Text style={styles.productSKU}>SKU: {item.sku}</Text>
          {item.show_on_website ? <Text style={styles.webTag}>On Website</Text> : null}
          <Text style={styles.productPrice}>
            Selling Price: â‚¹{item.selling_price}
          </Text>
        </View>

        <View style={styles.stockContainer}>
          <Text style={[
            styles.stockNumber,
            isLowStock && styles.lowStockText,
            isOutOfStock && styles.outOfStockText
          ]}>
            {item.current_stock}
          </Text>
          <Text style={styles.stockLabel}>
            {isOutOfStock ? 'OUT' : isLowStock ? 'LOW' : 'pcs'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.headerTitle}>All Products</Text>
            <Text style={styles.headerSubtitle}>Total: {products.length} items</Text>
          </View>
          <TouchableOpacity 
            style={styles.checkButton}
            onPress={() => navigation.navigate('InventoryCheck')}
          >
            <Text style={styles.checkButtonText}>Quick Check</Text>
          </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.checkButton, { marginLeft: 10 }]}
          onPress={() => navigation.navigate('CategoryManager')}
        >
          <Text style={styles.checkButtonText}>Categories</Text>
        </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={products}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderProduct}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>No products yet</Text>
            <TouchableOpacity 
              style={styles.addButton}
              onPress={() => navigation.navigate('AddProduct')}
            >
              <Text style={styles.addButtonText}>Add First Product</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <TouchableOpacity 
        style={styles.floatingButton}
        onPress={() => navigation.navigate('AddProduct')}
      >
        <Text style={styles.floatingButtonText}>+ Add Product</Text>
      </TouchableOpacity>
      <TouchableOpacity 
        style={styles.salesHistoryButton}
        onPress={() => navigation.navigate('SalesHistory')}
      >
        <Text style={styles.floatingButtonText}>Sales</Text>
      </TouchableOpacity>
      <TouchableOpacity 
        style={styles.bulkImportButton}
        onPress={() => navigation.navigate('BulkImport')}
        >
        <Text style={styles.floatingButtonText}>Bulk Import</Text>
        </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    backgroundColor: colors.darkChocolate,
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.milkTea,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  checkButton: {
    backgroundColor: colors.sakura,
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 8,
  },
  checkButtonText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: 'bold',
  },
  productCard: {
    backgroundColor: colors.white,
    margin: 10,
    padding: 15,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderLeftWidth: 4,
    borderLeftColor: colors.sakura,
  },
  outOfStock: {
    backgroundColor: '#FEE2E2',
    borderLeftColor: colors.error,
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    ...typography.headerSmall,
    marginBottom: 4,
  },
  productSKU: {
    ...typography.bodySmall,
    marginBottom: 4,
  },
  productPrice: {
    ...typography.body,
    color: colors.sakura,
    fontWeight: '600',
  },
  stockContainer: {
    alignItems: 'center',
    minWidth: 60,
  },
  stockNumber: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.sakura,
  },
  lowStockText: {
    color: colors.warning,
  },
  outOfStockText: {
    color: colors.error,
  },
  stockLabel: {
    ...typography.bodySmall,
    marginTop: 2,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyText: {
    ...typography.body,
    color: colors.gray,
    marginBottom: 20,
  },
  addButton: {
    backgroundColor: colors.sakura,
    padding: 12,
    borderRadius: 8,
  },
  addButtonText: {
    color: colors.white,
    fontWeight: 'bold',
  },
  floatingButton: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    backgroundColor: colors.sakura,
    paddingVertical: 15,
    paddingHorizontal: 25,
    borderRadius: 30,
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },
  floatingButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
  bulkImportButton: {
    position: 'absolute',
    bottom: 80,
    right: 20,
    backgroundColor: colors.aloewood,
    paddingVertical: 15,
    paddingHorizontal: 25,
    borderRadius: 30,
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },
  salesHistoryButton: {
    position: 'absolute',
    bottom: 140,
    right: 20,
    backgroundColor: colors.milkTea,
    paddingVertical: 15,
    paddingHorizontal: 25,
    borderRadius: 30,
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },
});


