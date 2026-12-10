import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { useEffect } from 'react';
import { View, Platform, ScrollView } from 'react-native';
import { storage } from './database/storageAdapter.cloud';

import Dashboard from './screens/Dashboard';  // ✅ ADD THIS
import AddProduct from './screens/AddProduct';
import BillingScreen from './screens/BillingScreen';
import ProductList from './screens/ProductList';
import EditProduct from './screens/EditProduct';
import BulkImport from './screens/BulkImport';
import InventoryCheck from './screens/InventoryCheck';
import SalesHistory from './screens/SalesHistory';

const Stack = createStackNavigator();

export default function App() {
  
  useEffect(() => {
    storage.init();
    console.log('✅ Database initialized');
  }, []);

  return (
    <View style={{ flex: 1, minHeight: Platform.OS === 'web' ? '100vh' : '100%', height: Platform.OS === 'web' ? '100vh' : '100%', overflow: Platform.OS === 'web' ? 'auto' : 'visible' }}>
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Dashboard">
        <Stack.Screen 
          name="Dashboard" 
          component={Dashboard}
          options={{ headerShown: false }}  // Custom header in Dashboard
        />
        <Stack.Screen 
          name="ProductList" 
          component={ProductList}
          options={{ title: 'All Products' }}
        />
        <Stack.Screen 
          name="AddProduct" 
          component={AddProduct}
          options={{ title: 'Add Product' }}
        />
        <Stack.Screen 
          name="Billing" 
          component={BillingScreen}
          options={{ title: 'Create Bill' }}
        />
        <Stack.Screen 
          name="EditProduct" 
          component={EditProduct}
          options={{ title: 'Edit Product' }}
        />
        <Stack.Screen 
          name="BulkImport" 
          component={BulkImport}
          options={{ title: 'Bulk Import' }}
        />
        <Stack.Screen 
          name="InventoryCheck" 
          component={InventoryCheck}
          options={{ headerShown: false }}
        />
        <Stack.Screen 
          name="SalesHistory" 
          component={SalesHistory}
          options={{ title: 'Sales History' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
    </View>
  );
}