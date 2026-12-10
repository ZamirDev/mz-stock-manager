import { useState, useEffect } from 'react';
import { View, Text, TextInput, FlatList, StyleSheet, TouchableOpacity } from 'react-native';
import { storage } from '../database/storageAdapter.cloud';
import { colors, typography } from '../constants/theme';

export default function InventoryCheck({ navigation }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [allProducts, setAllProducts] = useState([]);
  const [filteredProducts, setFilteredProducts] = useState([]);

  useEffect(() => {
    loadProducts();
  }, []);

  const loadProducts = async () => {
    try {
      const result = await storage.getAllProducts();
      setAllProducts(result);
      setFilteredProducts(result);
    } catch (error) {
      console.error('Error loading products:', error);
    }
  };

  useEffect(() => {
    if (searchQuery.trim() === '') {
      setFilteredProducts(allProducts);
    } else {
      const query = searchQuery.toLowerCase();
      const filtered = allProducts.filter(product => 
        product.base_name.toLowerCase().includes(query) ||
        (product.color && product.color.toLowerCase().includes(query)) ||
        (product.size && product.size.toLowerCase().includes(query)) ||
        product.sku.toLowerCase().includes(query)
      );
      setFilteredProducts(filtered);
    }
  }, [searchQuery, allProducts]);

  const renderProduct = ({ item }) => {
    const isLowStock = item.current_stock <= item.min_stock_level;
    const isOutOfStock = item.current_stock === 0;

    return (
      <View style={[
        styles.productCard,
        isOutOfStock && styles.outOfStock,
        isLowStock && !isOutOfStock && styles.lowStock
      ]}>
        <View style={styles.productInfo}>
          <Text style={styles.productName}>
            {item.base_name} {item.color} {item.size}
          </Text>
          <Text style={styles.productSKU}>SKU: {item.sku}</Text>
          <Text style={styles.productPrice}>Price: ₹{item.selling_price}</Text>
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
            {isOutOfStock ? 'OUT OF STOCK' : isLowStock ? 'LOW STOCK' : 'pieces'}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Inventory Check</Text>
        <Text style={styles.headerSubtitle}>
          Search any product to check stock
        </Text>
      </View>

      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="🔍 Search by name, color, size, or SKU..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoFocus={true}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity 
            style={styles.clearButton}
            onPress={() => setSearchQuery('')}
          >
            <Text style={styles.clearButtonText}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {searchQuery.length > 0 && (
        <Text style={styles.resultCount}>
          Found {filteredProducts.length} product{filteredProducts.length !== 1 ? 's' : ''}
        </Text>
      )}

      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderProduct}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📦</Text>
            <Text style={styles.emptyText}>
              {searchQuery ? 'No products found' : 'Start typing to search...'}
            </Text>
          </View>
        }
        contentContainerStyle={filteredProducts.length === 0 && styles.emptyList}
      />

      <TouchableOpacity 
        style={styles.backButton}
        onPress={() => navigation.goBack()}
      >
        <Text style={styles.backButtonText}>← Back</Text>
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
    paddingTop: 30,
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
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    margin: 15,
    borderRadius: 10,
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1,
    borderColor: colors.milkTea,
  },
  searchInput: {
    flex: 1,
    padding: 15,
    fontSize: 16,
    color: colors.darkChocolate,
  },
  clearButton: {
    padding: 15,
  },
  clearButtonText: {
    fontSize: 20,
    color: colors.gray,
  },
  resultCount: {
    paddingHorizontal: 15,
    marginBottom: 10,
    ...typography.body,
    fontWeight: '600',
  },
  productCard: {
    backgroundColor: colors.white,
    marginHorizontal: 15,
    marginBottom: 10,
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
  lowStock: {
    backgroundColor: '#FEF3C7',
    borderLeftColor: colors.warning,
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
    minWidth: 80,
  },
  stockNumber: {
    fontSize: 32,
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
    textAlign: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
  },
  emptyList: {
    flexGrow: 1,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 15,
  },
  emptyText: {
    ...typography.body,
    color: colors.gray,
  },
  backButton: {
    backgroundColor: colors.sakura,
    margin: 15,
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  backButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
});