import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions, Platform } from 'react-native';
import { LineChart, BarChart } from 'react-native-chart-kit';
import { storage } from '../database/storageAdapter.cloud';
import { colors, typography } from '../constants/theme';

const screenWidth = Dimensions.get('window').width;

export default function Dashboard({ navigation }) {
  const [stats, setStats] = useState({
    todayRevenue: 0,
    todayProducts: 0,
    todayBills: 0,
    weekRevenue: 0,
    todayProfit: 0,
    todayOnline: 0,
    todayInShop: 0,
  });

  const [weekData, setWeekData] = useState({
    labels: [],
    data: []
  });

  const [topProducts, setTopProducts] = useState([]);
  const [lowStockProducts, setLowStockProducts] = useState([]);
  const [outOfStockProducts, setOutOfStockProducts] = useState([]);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      // Get all sales
      const allSales = await storage.getAllSales();
      const allProducts = await storage.getAllProducts();

      // Calculate today's stats
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const todaySales = allSales.filter(sale => {
        const saleDate = new Date(sale.created_at);
        saleDate.setHours(0, 0, 0, 0);
        return saleDate.getTime() === today.getTime();
      });

      const todayRevenue = todaySales.reduce((sum, sale) => sum + sale.grand_total, 0);
      const todayBills = todaySales.length;

      // Calculate products sold today
      let todayProductCount = 0;
      let todayProfit = 0;
      let todayOnline = 0;
      let todayInShop = 0;

      for (const sale of todaySales) {
        const items = await storage.getSaleItems(sale.id);
        todayProductCount += items.reduce((sum, item) => sum + item.quantity, 0);
        
        // Calculate profit
        for (const item of items) {
          const product = allProducts.find(p => p.id === item.product_id);
          if (product) {
            const profit = (item.unit_price - product.purchase_price) * item.quantity;
            todayProfit += profit;
          }
        }

        // Count online vs in-shop
        if (sale.payment_method === 'Online') {
          todayOnline++;
        } else {
          todayInShop++;
        }
      }

      // Calculate last 7 days revenue
      const last7Days = [];
      const last7DaysRevenue = [];

      for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        date.setHours(0, 0, 0, 0);

        const dayRevenue = allSales
          .filter(sale => {
            const saleDate = new Date(sale.created_at);
            saleDate.setHours(0, 0, 0, 0);
            return saleDate.getTime() === date.getTime();
          })
          .reduce((sum, sale) => sum + sale.grand_total, 0);

        last7Days.push(date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }));
        last7DaysRevenue.push(dayRevenue);
      }

      const weekRevenue = last7DaysRevenue.reduce((sum, rev) => sum + rev, 0);

      // Get top 5 selling products
      const productSales = {};
      for (const sale of allSales) {
        const items = await storage.getSaleItems(sale.id);
        items.forEach(item => {
          if (!productSales[item.product_id]) {
            productSales[item.product_id] = {
              id: item.product_id,
              name: `${item.base_name} ${item.color} ${item.size}`,
              quantity: 0,
              revenue: 0
            };
          }
          productSales[item.product_id].quantity += item.quantity;
          productSales[item.product_id].revenue += item.subtotal;
        });
      }

      const topProductsArray = Object.values(productSales)
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 5);

      // Get low stock and out of stock products
      const lowStock = allProducts.filter(p => 
        p.current_stock > 0 && p.current_stock <= p.min_stock_level
      );

      const outOfStock = allProducts.filter(p => p.current_stock === 0);

      setStats({
        todayRevenue,
        todayProducts: todayProductCount,
        todayBills,
        weekRevenue,
        todayProfit,
        todayOnline,
        todayInShop,
      });

      setWeekData({
        labels: last7Days,
        data: last7DaysRevenue
      });

      setTopProducts(topProductsArray);
      setLowStockProducts(lowStock);
      setOutOfStockProducts(outOfStock);

    } catch (error) {
      console.error('Dashboard error:', error);
    }
  };

  const chartConfig = {
    backgroundGradientFrom: colors.white,
    backgroundGradientTo: colors.white,
    color: (opacity = 1) => colors.sakura,
    strokeWidth: 2,
    barPercentage: 0.5,
    decimalPlaces: 0,
    propsForLabels: {
      fontSize: 10,
      fill: colors.aloewood
    }
  };

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Dashboard</Text>
        <Text style={styles.headerSubtitle}>
          {new Date().toLocaleDateString('en-IN', { 
            weekday: 'long', 
            year: 'numeric', 
            month: 'long', 
            day: 'numeric' 
          })}
        </Text>
      </View>

      {/* Today's Stats - Key Metrics */}
      <View style={styles.statsContainer}>
        <View style={[styles.statCard, styles.statCardLarge]}>
          <Text style={styles.statLabel}>Today's Revenue</Text>
          <Text style={styles.statValue}>₹{stats.todayRevenue.toFixed(2)}</Text>
          <Text style={styles.statSubtext}>
            Profit: ₹{stats.todayProfit.toFixed(2)}
          </Text>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Products Sold</Text>
          <Text style={styles.statValue}>{stats.todayProducts}</Text>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Bills Created</Text>
          <Text style={styles.statValue}>{stats.todayBills}</Text>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Week Revenue</Text>
          <Text style={styles.statValue}>₹{stats.weekRevenue.toFixed(0)}</Text>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.statLabel}>In-Shop</Text>
          <Text style={styles.statValue}>{stats.todayInShop}</Text>
        </View>

        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Online</Text>
          <Text style={styles.statValue}>{stats.todayOnline}</Text>
        </View>
      </View>

      {/* 7-Day Revenue Chart */}
      <View style={styles.chartContainer}>
        <Text style={styles.sectionTitle}>Last 7 Days Revenue</Text>
        {weekData.data.length > 0 && (
          <LineChart
            data={{
              labels: weekData.labels,
              datasets: [{ data: weekData.data.length > 0 ? weekData.data : [0] }]
            }}
            width={screenWidth - 40}
            height={220}
            chartConfig={chartConfig}
            bezier
            style={styles.chart}
          />
        )}
      </View>

      {/* Top Selling Products */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>🏆 Top 5 Selling Products</Text>
        {topProducts.map((product, index) => (
          <View key={product.id} style={styles.productItem}>
            <View style={styles.productRank}>
              <Text style={styles.rankText}>{index + 1}</Text>
            </View>
            <View style={styles.productInfo}>
              <Text style={styles.productName}>{product.name}</Text>
              <Text style={styles.productStats}>
                Sold: {product.quantity} | Revenue: ₹{product.revenue.toFixed(0)}
              </Text>
            </View>
          </View>
        ))}
        {topProducts.length === 0 && (
          <Text style={styles.emptyText}>No sales data yet</Text>
        )}
      </View>

      {/* Stock Alerts */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>⚠️ Stock Alerts</Text>
        
        {outOfStockProducts.length > 0 && (
          <View style={styles.alertBox}>
            <Text style={styles.alertTitle}>🔴 Out of Stock ({outOfStockProducts.length})</Text>
            {outOfStockProducts.slice(0, 3).map(product => (
              <Text key={product.id} style={styles.alertText}>
                • {product.base_name} {product.color} {product.size}
              </Text>
            ))}
            {outOfStockProducts.length > 3 && (
              <Text style={styles.alertMore}>
                +{outOfStockProducts.length - 3} more...
              </Text>
            )}
          </View>
        )}

        {lowStockProducts.length > 0 && (
          <View style={[styles.alertBox, styles.alertBoxWarning]}>
            <Text style={styles.alertTitle}>🟡 Low Stock ({lowStockProducts.length})</Text>
            {lowStockProducts.slice(0, 3).map(product => (
              <Text key={product.id} style={styles.alertText}>
                • {product.base_name} {product.color} {product.size} ({product.current_stock} left)
              </Text>
            ))}
            {lowStockProducts.length > 3 && (
              <Text style={styles.alertMore}>
                +{lowStockProducts.length - 3} more...
              </Text>
            )}
          </View>
        )}

        {outOfStockProducts.length === 0 && lowStockProducts.length === 0 && (
          <Text style={styles.emptyText}> All products have good stock levels</Text>
        )}
      </View>

      {/* Quick Actions */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.quickActions}>
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => navigation.navigate('AddProduct')}
          >
            <Text style={styles.actionButtonText}>➕ Add Product</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => navigation.navigate('Billing')}
          >
            <Text style={styles.actionButtonText}>💳 Create Bill</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => navigation.navigate('SalesHistory')}
          >
            <Text style={styles.actionButtonText}>📊 View Sales</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => navigation.navigate('ProductList')}
          >
            <Text style={styles.actionButtonText}>📦 All Products</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    ...(Platform.OS === 'web' ? { height: '100vh', overflowY: 'auto' } : {}),
    backgroundColor: colors.background,
  },
  header: {
    backgroundColor: colors.darkChocolate,
    padding: 20,
    paddingTop: Platform.OS === 'web' ? 20 : 40,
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
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 10,
    gap: 10,
  },
  statCard: {
    backgroundColor: colors.white,
    padding: 15,
    borderRadius: 12,
    width: (screenWidth - 40) / 2 - 5,
    borderLeftWidth: 4,
    borderLeftColor: colors.sakura,
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statCardLarge: {
    width: screenWidth - 40,
  },
  statLabel: {
    ...typography.bodySmall,
    marginBottom: 5,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.darkChocolate,
  },
  statSubtext: {
    ...typography.bodySmall,
    color: colors.sakura,
    marginTop: 5,
  },
  chartContainer: {
    backgroundColor: colors.white,
    margin: 20,
    padding: 15,
    borderRadius: 12,
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  chart: {
    marginVertical: 10,
    borderRadius: 8,
  },
  section: {
    backgroundColor: colors.white,
    margin: 20,
    marginTop: 0,
    padding: 15,
    borderRadius: 12,
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    ...typography.headerMedium,
    marginBottom: 15,
  },
  productItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.lightGray,
  },
  productRank: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.sakura,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  rankText: {
    color: colors.white,
    fontWeight: 'bold',
    fontSize: 14,
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    ...typography.headerSmall,
    marginBottom: 2,
  },
  productStats: {
    ...typography.bodySmall,
  },
  alertBox: {
    backgroundColor: '#FEE2E2',
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: colors.error,
  },
  alertBoxWarning: {
    backgroundColor: '#FEF3C7',
    borderLeftColor: colors.warning,
  },
  alertTitle: {
    ...typography.headerSmall,
    marginBottom: 8,
  },
  alertText: {
    ...typography.body,
    marginBottom: 4,
  },
  alertMore: {
    ...typography.bodySmall,
    fontStyle: 'italic',
    marginTop: 4,
  },
  emptyText: {
    ...typography.body,
    textAlign: 'center',
    padding: 20,
    color: colors.gray,
  },
  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  actionButton: {
    backgroundColor: colors.sakura,
    padding: 15,
    borderRadius: 10,
    width: (screenWidth - 60) / 2,
    alignItems: 'center',
  },
  actionButtonText: {
    color: colors.white,
    fontWeight: 'bold',
    fontSize: 14,
  },
});
