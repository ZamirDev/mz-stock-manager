import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as XLSX from 'xlsx';
import { storage } from '../database/storageAdapter.cloud';
import { showAlert } from '../utils/alerts';
import { colors, typography } from '../constants/theme';

export default function BulkImport({ navigation }) {
  const [importResults, setImportResults] = useState(null);
  const [importing, setImporting] = useState(false);

  const generateSKU = (baseName, color, size) => {
    const base = (baseName || 'PRD').substring(0, 3).toUpperCase();
    const col = (color || 'NA').substring(0, 3).toUpperCase();
    const sz = (size || 'NA').toUpperCase();
    const timestamp = Date.now().toString().slice(-6);
    return `${base}-${col}-${sz}-${timestamp}`;
  };

  const parseCSV = (text) => {
    const lines = text.split('\n').filter(line => line.trim());
    if (lines.length < 2) return [];

    const headers = lines[0].split(',').map(h => h.trim());
    const data = [];

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(',').map(v => v.trim());
      const row = {};
      headers.forEach((header, index) => {
        row[header] = values[index] || '';
      });
      data.push(row);
    }

    return data;
  };

  const parseExcel = (base64Data) => {
    try {
      const workbook = XLSX.read(base64Data, { type: 'base64' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(worksheet);
      return data;
    } catch (error) {
      throw new Error('Failed to parse Excel file: ' + error.message);
    }
  };

  const pickAndImportFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'text/comma-separated-values', 
          'text/csv', 
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        ],
        copyToCacheDirectory: true,
      });

      if (result.canceled) {
        return;
      }

      const file = result.assets[0];
      
      if (!file.uri) {
        showAlert('Error', 'Could not read file');
        return;
      }

      setImporting(true);

      let data = [];
      const fileName = file.name.toLowerCase();

      if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
        // Excel file
        const base64 = await FileSystem.readAsStringAsync(file.uri, {
          encoding: 'base64',
        });
        data = parseExcel(base64);
      } else if (fileName.endsWith('.csv')) {
        // CSV file
        const fileContent = await FileSystem.readAsStringAsync(file.uri);
        data = parseCSV(fileContent);
      } else {
        setImporting(false);
        showAlert('Error', 'Please select a CSV or Excel file');
        return;
      }

      if (data.length === 0) {
        setImporting(false);
        showAlert('Error', 'File is empty or invalid format');
        return;
      }

      // Import products
      await importProducts(data);

    } catch (err) {
      setImporting(false);
      showAlert('Error', 'Failed to read file: ' + err.message);
      console.error('Import error:', err);
    }
  };

  const importProducts = async (data) => {
    let successCount = 0;
    let errorCount = 0;
    const errors = [];

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      
      try {
        const baseName = row.Name || row.name || row.ProductName || row.Product || row['Product Name'];
        const color = row.Color || row.color || row.Colour || '';
        const size = row.Size || row.size || '';
        const sellingPrice = parseFloat(row.Price || row.price || row.SellingPrice || row['Selling Price'] || 0);
        const stock = parseInt(row.Stock || row.stock || row.Quantity || row.quantity || row.Qty || 0);
        const purchasePrice = parseFloat(row.PurchasePrice || row['Purchase Price'] || row.Cost || 0);

        if (!baseName) {
          errors.push(`Row ${i + 2}: Missing product name`);
          errorCount++;
          continue;
        }

        if (!sellingPrice || sellingPrice <= 0) {
          errors.push(`Row ${i + 2}: Invalid price`);
          errorCount++;
          continue;
        }

        const sku = generateSKU(baseName, color, size);

        await storage.insertProduct(
          baseName,
          color,
          size,
          sku,
          purchasePrice,
          sellingPrice,
          stock
        );

        successCount++;
      } catch (error) {
        errors.push(`Row ${i + 2}: ${error.message}`);
        errorCount++;
      }
    }

    setImporting(false);
    setImportResults({
      total: data.length,
      success: successCount,
      errors: errorCount,
      errorDetails: errors,
    });

    showAlert(
      'Import Complete!',
      `✅ ${successCount} products added\n❌ ${errorCount} failed`,
      [{ text: 'OK' }]
    );
  };

  const addSampleProducts = async () => {
    const sampleData = [
      { name: 'Kurti', color: 'Red', size: 'XL', price: 800, stock: 10 },
      { name: 'Kurti', color: 'Blue', size: 'XL', price: 800, stock: 5 },
      { name: 'Salwar', color: 'Green', size: 'M', price: 600, stock: 8 },
      { name: 'Dupatta', color: 'Pink', size: 'L', price: 300, stock: 15 },
      { name: 'Lehenga', color: 'Golden', size: 'XXL', price: 1500, stock: 3 },
    ];

    let successCount = 0;
    for (const item of sampleData) {
      try {
        const sku = generateSKU(item.name, item.color, item.size);
        await storage.insertProduct(
          item.name,
          item.color,
          item.size,
          sku,
          0,
          item.price,
          item.stock
        );
        successCount++;
      } catch (error) {
        console.error('Sample insert error:', error);
      }
    }

    showAlert('Success', `Added ${successCount} sample products`);
    setImportResults({ total: 5, success: successCount, errors: 0, errorDetails: [] });
  };

  const showTemplate = () => {
    showAlert(
      'Excel/CSV Template',
      'Create a spreadsheet with these columns:\n\n' +
      'Column Headers (First Row):\n' +
      '• Name\n' +
      '• Color\n' +
      '• Size\n' +
      '• Price\n' +
      '• Stock\n\n' +
      'Example Data:\n' +
      'Kurti | Red | XL | 800 | 10\n' +
      'Kurti | Blue | XL | 800 | 5\n' +
      'Salwar | Green | M | 600 | 8\n\n' +
      'Required: Name, Price\n' +
      'Optional: Color, Size, Stock',
      [{ text: 'OK' }]
    );
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.header}>Bulk Import Products</Text>
      <Text style={styles.subtitle}>
        Upload Excel (.xlsx) or CSV file
      </Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>📋 Step 1: Prepare File</Text>
        <Text style={styles.instructions}>
          Create Excel or CSV with product details
        </Text>
        
        <TouchableOpacity 
          style={styles.templateButton} 
          onPress={showTemplate}
        >
          <Text style={styles.templateButtonText}>View Template Format</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>📂 Step 2: Upload File</Text>
        <Text style={styles.fileTypes}>Accepts: .xlsx, .xls, .csv</Text>
        
        <TouchableOpacity 
          style={styles.uploadButton} 
          onPress={pickAndImportFile}
          disabled={importing}
        >
          <Text style={styles.uploadButtonText}>
            {importing ? 'Importing...' : '📁 Choose File & Import'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>🧪 Or Add Sample Products</Text>
        
        <TouchableOpacity 
          style={styles.sampleButton} 
          onPress={addSampleProducts}
        >
          <Text style={styles.sampleButtonText}>Add 5 Sample Products</Text>
        </TouchableOpacity>
      </View>

      {importResults && (
        <View style={styles.resultsSection}>
          <Text style={styles.sectionTitle}>📊 Import Results</Text>
          
          <View style={styles.resultCard}>
            <Text style={styles.resultText}>
              Total Rows: <Text style={styles.resultNumber}>{importResults.total}</Text>
            </Text>
            <Text style={styles.resultText}>
              ✅ Success: <Text style={[styles.resultNumber, styles.successText]}>{importResults.success}</Text>
            </Text>
            <Text style={styles.resultText}>
              ❌ Errors: <Text style={[styles.resultNumber, styles.errorText]}>{importResults.errors}</Text>
            </Text>
          </View>

          {importResults.errorDetails && importResults.errorDetails.length > 0 && (
            <View style={styles.errorList}>
              <Text style={styles.errorTitle}>Error Details:</Text>
              {importResults.errorDetails.slice(0, 10).map((err, index) => (
                <Text key={index} style={styles.errorItem}>• {err}</Text>
              ))}
              {importResults.errorDetails.length > 10 && (
                <Text style={styles.errorItem}>... and {importResults.errorDetails.length - 10} more</Text>
              )}
            </View>
          )}

          <TouchableOpacity 
            style={styles.viewProductsButton}
            onPress={() => navigation.navigate('ProductList')}
          >
            <Text style={styles.viewProductsButtonText}>View All Products</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: 20,
  },
  header: {
    ...typography.headerLarge,
    marginTop: 10,
    marginBottom: 5,
  },
  subtitle: {
    ...typography.body,
    color: colors.aloewood,
    marginBottom: 30,
  },
  section: {
    marginBottom: 25,
  },
  sectionTitle: {
    ...typography.headerMedium,
    marginBottom: 10,
  },
  instructions: {
    ...typography.body,
    color: colors.aloewood,
    marginBottom: 15,
  },
  fileTypes: {
    ...typography.bodySmall,
    fontStyle: 'italic',
    marginBottom: 10,
  },
  templateButton: {
    backgroundColor: colors.milkTea,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  templateButtonText: {
    color: colors.white,
    fontWeight: 'bold',
  },
  uploadButton: {
    backgroundColor: colors.sakura,
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  uploadButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
  sampleButton: {
    backgroundColor: colors.aloewood,
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  sampleButtonText: {
    color: colors.white,
    fontWeight: 'bold',
  },
  resultsSection: {
    marginTop: 20,
    backgroundColor: colors.white,
    padding: 15,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.milkTea,
  },
  resultCard: {
    backgroundColor: colors.white,
    padding: 15,
    borderRadius: 8,
    marginBottom: 15,
  },
  resultText: {
    ...typography.body,
    marginBottom: 8,
  },
  resultNumber: {
    fontWeight: 'bold',
    fontSize: 18,
  },
  successText: {
    color: colors.success,
  },
  errorText: {
    color: colors.error,
  },
  errorList: {
    backgroundColor: '#FEE2E2',
    padding: 15,
    borderRadius: 8,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  errorTitle: {
    fontWeight: 'bold',
    marginBottom: 8,
    color: colors.error,
  },
  errorItem: {
    ...typography.bodySmall,
    color: colors.aloewood,
    marginBottom: 4,
  },
  viewProductsButton: {
    backgroundColor: colors.sakura,
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  viewProductsButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
});
