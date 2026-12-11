import { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Switch, Image, Platform } from 'react-native';
import { storage } from '../database/storageAdapter.cloud';
import { showAlert, showConfirm } from '../utils/alerts';
import { colors, typography } from '../constants/theme';
import { fetchWebsiteCategories, syncProductToWebsite, deleteWebsiteProduct, uploadWebsiteImage } from '../services/websiteCatalogSync';

export default function EditProduct({ route, navigation }) {
  const { productId } = route.params;

  const [product, setProduct] = useState(null);
  const [baseName, setBaseName] = useState('');
  const [color, setColor] = useState('');
  const [size, setSize] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [currentStock, setCurrentStock] = useState('');
  const [minStockLevel, setMinStockLevel] = useState('');
  const [addStock, setAddStock] = useState('');

  // Website/catalog fields
  const [showOnWebsite, setShowOnWebsite] = useState(false);
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [mrp, setMrp] = useState('');
  const [sizes, setSizes] = useState('');
  const [colors, setColors] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrls, setImageUrls] = useState([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [websiteProductId, setWebsiteProductId] = useState(null);
  const [websiteCategories, setWebsiteCategories] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadProduct();
    loadCategories();
  }, []);

  const loadCategories = async () => {
    try {
      const cats = await fetchWebsiteCategories();
      setWebsiteCategories(cats);
    } catch (e) {
      console.log('Could not load website categories:', e?.message || e);
    }
  };

  const normalizeImageList = (value, fallback) => {
    if (Array.isArray(value)) return value.filter(Boolean);
    if (typeof value === 'string' && value.trim()) {
      return value.split(',').map(v => v.trim()).filter(Boolean);
    }
    if (fallback) return [fallback];
    return [];
  };

  const loadProduct = async () => {
    try {
      const result = await storage.getProduct(productId);
      if (result) {
        setProduct(result);
        setBaseName(result.base_name || '');
        setColor(result.color || '');
        setSize(result.size || '');
        setPurchasePrice((result.purchase_price ?? '').toString());
        setSellingPrice((result.selling_price ?? '').toString());
        setCurrentStock((result.current_stock ?? 0).toString());
        setMinStockLevel((result.min_stock_level ?? 5).toString());

        setShowOnWebsite(!!result.show_on_website);
        setCategory(result.category || '');
        setMrp(result.mrp === null || result.mrp === undefined ? '' : String(result.mrp));
        setSizes(Array.isArray(result.sizes) ? result.sizes.join(', ') : (result.sizes || ''));
        setColors(Array.isArray(result.colors) ? result.colors.join(', ') : (result.colors || ''));
        setDescription(result.description || '');
        setImageUrls(normalizeImageList(result.image_urls, result.image_url));
        setWebsiteProductId(result.website_product_id || null);
      }
    } catch (error) {
      showAlert('Error', error.message);
    }
  };

  const pickImages = async () => {
    if (Platform.OS !== 'web') {
      showAlert('Not supported', 'Image upload from device is currently supported on web.');
      return;
    }
    try {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/webp';
      input.multiple = true;
      input.onchange = async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        setUploadingImages(true);
        try {
          const uploaded = [];
          for (const file of files) {
            const url = await uploadWebsiteImage(file);
            uploaded.push(url);
          }
          setImageUrls((prev) => [...prev, ...uploaded]);
          showAlert('Success', `${uploaded.length} image(s) uploaded.`);
        } catch (err) {
          showAlert('Upload failed', err.message || 'Could not upload image');
        } finally {
          setUploadingImages(false);
          input.value = '';
        }
      };
      input.click();
    } catch (err) {
      showAlert('Error', err.message || 'Could not open file picker');
    }
  };

  const removeImage = (url) => {
    setImageUrls((prev) => prev.filter((u) => u !== url));
  };

  const handleUpdate = async () => {
    if (!baseName || !sellingPrice) {
      showAlert('Error', 'Name and Selling Price are required');
      return;
    }
    if (showOnWebsite && !category.trim()) {
      showAlert('Error', 'Please select/enter a Category for the website');
      return;
    }

    setSaving(true);
    try {
      const updates = {
        base_name: baseName.trim(),
        color: color.trim(),
        size: size.trim(),
        purchase_price: parseFloat(purchasePrice) || 0,
        selling_price: parseFloat(sellingPrice),
        current_stock: parseInt(currentStock, 10) || 0,
        min_stock_level: parseInt(minStockLevel, 10) || 0,
        show_on_website: showOnWebsite,
        category: category.trim(),
      subcategory: subcategory.trim(),
        mrp: mrp === '' ? null : parseFloat(mrp),
        sizes: sizes.trim() || size.trim(),
        colors: colors.trim() || color.trim(),
        description: description.trim(),
        image_urls: imageUrls,
        website_product_id: websiteProductId,
      };

      const updated = await storage.updateProduct(productId, updates);
      const productForSync = { ...(updated || {}), ...updates, id: productId };

      let websiteMessage = '';
      try {
        const syncResult = await syncProductToWebsite(productForSync, async (newWebsiteId) => {
          await storage.updateProduct(productId, { website_product_id: newWebsiteId });
          setWebsiteProductId(newWebsiteId);
        });
        if (showOnWebsite && syncResult?.synced) {
          websiteMessage = '\n\n✅ Website catalog updated.';
        } else if (!showOnWebsite && syncResult?.removed) {
          websiteMessage = '\n\n✅ Removed from website catalog.';
        }
      } catch (syncErr) {
        websiteMessage = `\n\n⚠️ Saved in stock manager, but website sync failed: ${syncErr.message}`;
      }

      showAlert('Success', `Product updated!${websiteMessage}`, [
        { text: 'OK', onPress: () => navigation.goBack() }
      ]);
    } catch (error) {
      showAlert('Error', error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddStock = () => {
    if (!addStock || parseInt(addStock, 10) <= 0) {
      showAlert('Error', 'Enter valid quantity to add');
      return;
    }

    const newStock = parseInt(currentStock, 10) + parseInt(addStock, 10);
    setCurrentStock(newStock.toString());
    setAddStock('');

    showAlert('Success', 'Added ' + addStock + ' pieces. New stock: ' + newStock);
  };

  const handleDeleteProduct = () => {
    showConfirm(
      'Delete Product?',
      'Are you sure you want to delete ' + baseName + (color ? ' ' + color : '') + (size ? ' ' + size : '') + '?',
      async () => {
        try {
          // remove from website catalog too
          if (websiteProductId) {
            try {
              await deleteWebsiteProduct(websiteProductId);
            } catch (e) {
              console.log('Website delete failed (continuing):', e?.message || e);
            }
          }
          await storage.deleteProduct(productId);
          showAlert('Deleted', 'Product deleted successfully', [
            { text: 'OK', onPress: () => navigation.goBack() }
          ]);
        } catch (error) {
          showAlert('Error', error.message);
        }
      },
      'Delete'
    );
  };

  if (!product) {
    return (
      <View style={styles.container}>
        <Text>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} keyboardShouldPersistTaps="handled">
      <Text style={styles.header}>Edit Product</Text>
      <Text style={styles.sku}>SKU: {product.sku}</Text>
      {showOnWebsite && <Text style={styles.webBadge}>🌐 Shown on website</Text>}

      <View style={styles.quickAddSection}>
        <Text style={styles.sectionTitle}>📦 Quick Add Stock</Text>
        <Text style={styles.currentStockText}>
          Current Stock: <Text style={styles.stockNumber}>{currentStock}</Text> pieces
        </Text>

        <View style={styles.addStockRow}>
          <TextInput
            style={[styles.input, styles.addStockInput]}
            placeholder="Add quantity"
            value={addStock}
            onChangeText={setAddStock}
            keyboardType="numeric"
          />
          <TouchableOpacity style={styles.addStockButton} onPress={handleAddStock}>
            <Text style={styles.addStockButtonText}>+ Add</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Product Details</Text>

      <Text style={styles.label}>Product Name *</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g., Kurti"
        value={baseName}
        onChangeText={setBaseName}
      />

      <Text style={styles.label}>Color</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g., Red"
        value={color}
        onChangeText={setColor}
      />

      <Text style={styles.label}>Size</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g., XL"
        value={size}
        onChangeText={setSize}
      />

      <Text style={styles.label}>Purchase Price</Text>
      <TextInput
        style={styles.input}
        placeholder="0"
        value={purchasePrice}
        onChangeText={setPurchasePrice}
        keyboardType="numeric"
      />

      <Text style={styles.label}>Selling Price *</Text>
      <TextInput
        style={styles.input}
        placeholder="0"
        value={sellingPrice}
        onChangeText={setSellingPrice}
        keyboardType="numeric"
      />

      <Text style={styles.label}>Current Stock (pieces)</Text>
      <TextInput
        style={styles.input}
        placeholder="0"
        value={currentStock}
        onChangeText={setCurrentStock}
        keyboardType="numeric"
      />

      <Text style={styles.label}>Low Stock Alert Level</Text>
      <TextInput
        style={styles.input}
        placeholder="5"
        value={minStockLevel}
        onChangeText={setMinStockLevel}
        keyboardType="numeric"
      />

      {/* Website sync section */}
      <View style={styles.websiteSection}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Show on MZ Website</Text>
            <Text style={styles.sectionHint}>Tick this to publish/update this product on the customer website.</Text>
          </View>
          <Switch
            value={showOnWebsite}
            onValueChange={(val) => {
              setShowOnWebsite(val);
              if (val) {
                if (!sizes && size) setSizes(size);
                if (!colors && color) setColors(color);
                if (!mrp && sellingPrice) setMrp(String(sellingPrice));
              }
            }}
            trackColor={{ false: colors.milkTea, true: colors.sakura }}
            thumbColor={showOnWebsite ? colors.white : '#f4f3f4'}
          />
        </View>

        {showOnWebsite && (
          <View style={{ marginTop: 10 }}>
            <TouchableOpacity
              style={styles.autofillBtn}
              onPress={() => {
                if (size) setSizes(size);
                if (color) setColors(color);
                if (sellingPrice) setMrp(String(sellingPrice));
                if (baseName && !description) setDescription(baseName.trim());
              }}
            >
              <Text style={styles.autofillBtnText}>↘ Auto-fill website fields from product details</Text>
            </TouchableOpacity>

            <Text style={styles.label}>Category (for website) *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., Nightwear / Kurti / Co-ord Set"
              value={category}
              onChangeText={setCategory}
            />
            {websiteCategories.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
                {websiteCategories.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.chip, category === c.name && styles.chipActive]}
                    onPress={() => setCategory(c.name)}
                  >
                    <Text style={[styles.chipText, category === c.name && styles.chipTextActive]}>{c.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <Text style={styles.label}>Subcategory (optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., Cotton Kurti / Anarkali"
              value={subcategory}
              onChangeText={setSubcategory}
            />
            {(() => { const subs = (websiteCategories||[]).filter(c => c.parent_name && category && c.parent_name.toLowerCase() === category.toLowerCase()); return subs.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
                {subs.map((c) => (
                  <TouchableOpacity key={c.id} style={[styles.chip, subcategory === c.name && styles.chipActive]} onPress={() => setSubcategory(c.name)}>
                    <Text style={[styles.chipText, subcategory === c.name && styles.chipTextActive]}>{c.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : null; })()}

            <Text style={styles.label}>MRP (optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., 999"
              value={mrp}
              onChangeText={setMrp}
              keyboardType="numeric"
            />

            <Text style={styles.label}>Sizes for website (comma separated)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., M, L, XL, XXL (defaults to Size above)"
              value={sizes}
              onChangeText={setSizes}
            />

            <Text style={styles.label}>Colors for website (comma separated)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., Red, Blue (defaults to Color above)"
              value={colors}
              onChangeText={setColors}
            />

            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              placeholder="Fabric, fit, details..."
              value={description}
              onChangeText={setDescription}
              multiline
            />

            <Text style={styles.label}>Product Images</Text>
            <TouchableOpacity style={styles.uploadBtn} onPress={pickImages} disabled={uploadingImages}>
              <Text style={styles.uploadBtnText}>{uploadingImages ? 'Uploading...' : '+ Add Images'}</Text>
            </TouchableOpacity>
            <Text style={styles.helperText}>Select one or more images (JPG/PNG/WebP). They will be uploaded and shown on the website.</Text>

            {imageUrls.length > 0 && (
              <View style={styles.imagesWrap}>
                {imageUrls.map((url, idx) => (
                  <View key={`${url}-${idx}`} style={styles.imageCard}>
                    <Image source={{ uri: url }} style={styles.previewImage} />
                    <TouchableOpacity style={styles.removeImageBtn} onPress={() => removeImage(url)}>
                      <Text style={styles.removeImageText}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </View>

      <TouchableOpacity style={[styles.updateButton, saving && { opacity: 0.7 }]} onPress={handleUpdate} disabled={saving}>
        <Text style={styles.buttonText}>{saving ? 'Saving...' : 'Update Product'}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.deleteButton} onPress={handleDeleteProduct}>
        <Text style={styles.buttonText}>Delete Product</Text>
      </TouchableOpacity>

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
  contentContainer: {
    paddingBottom: 40,
  },
  header: {
    ...typography.headerLarge,
    marginTop: 10,
    marginBottom: 5,
  },
  sku: {
    ...typography.bodySmall,
    marginBottom: 4,
  },
  webBadge: {
    color: colors.sakura,
    fontWeight: '700',
    marginBottom: 12,
  },
  quickAddSection: {
    backgroundColor: colors.white,
    padding: 15,
    borderRadius: 10,
    marginBottom: 20,
    borderWidth: 2,
    borderColor: colors.sakura,
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    ...typography.headerMedium,
    marginBottom: 10,
  },
  currentStockText: {
    ...typography.body,
    marginBottom: 10,
  },
  stockNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.sakura,
  },
  addStockRow: {
    flexDirection: 'row',
  },
  addStockInput: {
    flex: 1,
    marginRight: 10,
  },
  addStockButton: {
    backgroundColor: colors.sakura,
    paddingHorizontal: 20,
    borderRadius: 8,
    justifyContent: 'center',
  },
  addStockButtonText: {
    color: colors.white,
    fontWeight: 'bold',
    fontSize: 16,
  },
  label: {
    ...typography.headerSmall,
    marginTop: 15,
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.milkTea,
    backgroundColor: colors.white,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: colors.darkChocolate,
  },
  multiline: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  updateButton: {
    backgroundColor: colors.sakura,
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
    shadowColor: colors.darkChocolate,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  deleteButton: {
    backgroundColor: colors.error,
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
  buttonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
  websiteSection: {
    marginTop: 24,
    padding: 14,
    backgroundColor: colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.milkTea,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sectionHint: {
    ...typography.bodySmall,
    marginTop: 4,
    color: colors.aloewood,
  },
  helperText: {
    ...typography.bodySmall,
    marginTop: 6,
    color: colors.aloewood,
    fontStyle: 'italic',
  },
  chipsRow: {
    marginTop: 8,
    marginBottom: 4,
  },
  chip: {
    backgroundColor: '#F7EDF2',
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#EADDE4',
  },
  chipActive: {
    backgroundColor: colors.sakura,
    borderColor: colors.sakura,
  },
  chipText: {
    color: colors.aloewood,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.white,
  },
  uploadBtn: {
    backgroundColor: '#F7EDF2',
    borderWidth: 1,
    borderColor: colors.sakura,
    borderStyle: 'dashed',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  uploadBtnText: {
    color: colors.sakura,
    fontWeight: '700',
    fontSize: 14,
  },
  autofillBtn: {
    backgroundColor: '#FFF4F7',
    borderWidth: 1,
    borderColor: '#F0C9D6',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  autofillBtnText: {
    color: colors.sakura,
    fontWeight: '700',
    fontSize: 13,
  },
  imagesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  imageCard: {
    width: 110,
  },
  previewImage: {
    width: 110,
    height: 110,
    borderRadius: 8,
    backgroundColor: '#f3e8ee',
  },
  removeImageBtn: {
    marginTop: 6,
    backgroundColor: '#fff0f3',
    borderRadius: 6,
    paddingVertical: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#f2ccd6',
  },
  removeImageText: {
    color: '#b23a5a',
    fontSize: 12,
    fontWeight: '600',
  },
});
