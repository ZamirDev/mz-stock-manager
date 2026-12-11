import { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Switch, Image, Platform } from 'react-native';
import { storage } from '../database/storageAdapter.cloud';
import { showAlert } from '../utils/alerts';
import { colors, typography } from '../constants/theme';
import { fetchWebsiteCategories, syncProductToWebsite, uploadWebsiteImage } from '../services/websiteCatalogSync';

export default function AddProduct({ navigation }) {
  const [baseName, setBaseName] = useState('');
  const [color, setColor] = useState('');
  const [size, setSize] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [stock, setStock] = useState('');

  // Website/catalog fields
  const [showOnWebsite, setShowOnWebsite] = useState(false);
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [mrp, setMrp] = useState('');
  const [sizes, setSizes] = useState('');
  const [colors, setColors] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrls, setImageUrls] = useState([]); // array of uploaded URLs
  const [uploadingImages, setUploadingImages] = useState(false);
  const [websiteCategories, setWebsiteCategories] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    try {
      const cats = await fetchWebsiteCategories();
      setWebsiteCategories(cats);
    } catch (e) {
      // non-blocking; category can still be typed manually
      console.log('Could not load website categories:', e?.message || e);
    }
  };

  const generateSKU = () => {
    const base = baseName.substring(0, 3).toUpperCase() || 'PRD';
    const col = (color || 'NA').substring(0, 3).toUpperCase();
    const sz = (size || 'NA').toUpperCase();
    return `${base}-${col}-${sz}-${Date.now()}`;
  };

  const pickImages = async () => {
    if (Platform.OS !== 'web') {
      showAlert('Not supported', 'Image upload from device is currently supported on web. You can paste image URLs for now.');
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

  const handleAddProduct = async () => {
    if (!baseName || !sellingPrice || !stock) {
      showAlert('Error', 'Please fill Name, Selling Price, and Stock');
      return;
    }
    if (showOnWebsite && !category.trim()) {
      showAlert('Error', 'Please select/enter a Category for the website');
      return;
    }

    const sku = generateSKU();
    setSaving(true);
    try {
      const result = await storage.insertProduct({
        base_name: baseName.trim(),
        color: color.trim(),
        size: size.trim(),
        sku,
        purchase_price: parseFloat(purchasePrice) || 0,
        selling_price: parseFloat(sellingPrice),
        current_stock: parseInt(stock, 10) || 0,
        // website fields
        show_on_website: showOnWebsite,
        category: category.trim(),
        subcategory: subcategory.trim(),
        mrp: mrp === '' ? null : parseFloat(mrp),
        sizes: sizes.trim() || size.trim(),
        colors: colors.trim() || color.trim(),
        description: description.trim(),
        image_urls: imageUrls,
      });

      const savedId = result?.lastInsertRowId || result?.data?.id;
      let websiteMessage = '';
      if (savedId) {
        try {
          const productForSync = {
            id: savedId,
            base_name: baseName.trim(),
            color: color.trim(),
            size: size.trim(),
            selling_price: parseFloat(sellingPrice),
            mrp: mrp === '' ? null : parseFloat(mrp),
            category: category.trim(),
            subcategory: subcategory.trim(),
            sizes: sizes.trim() || size.trim(),
            colors: colors.trim() || color.trim(),
            description: description.trim(),
            image_urls: imageUrls,
            show_on_website: showOnWebsite,
            website_product_id: null,
            current_stock: parseInt(stock, 10) || 0,
          };
          const syncResult = await syncProductToWebsite(productForSync, async (websiteProductId) => {
            try { await storage.updateProduct(savedId, { website_product_id: websiteProductId }); }
            catch (e) { console.log('Could not save website_product_id locally:', e?.message || e); }
          });
          if (syncResult?.synced) websiteMessage = '\n\n✅ Also published to MZ website.';
          else if (syncResult?.reason === 'missing_website_columns') websiteMessage = '\n\n⚠️ Saved in stock manager. Run database/supabase-setup-one-project.sql in your Supabase (SQL Editor) to enable website-sync tracking.';
          else if (showOnWebsite && syncResult?.skipped) websiteMessage = `\n\n⚠️ Saved in stock manager, but website sync was skipped (${syncResult.reason || 'unknown'}).`;
        } catch (syncErr) {
          websiteMessage = `\n\n⚠️ Saved in stock manager, but website sync failed: ${syncErr.message}`;
        }
      }

      showAlert('Success', `${baseName.trim()} added!${websiteMessage}`);

      // Clear form
      setBaseName('');
      setColor('');
      setSize('');
      setPurchasePrice('');
      setSellingPrice('');
      setStock('');
      setCategory('');
      setSubcategory('');
      setMrp('');
      setSizes('');
      setColors('');
      setDescription('');
      setImageUrls([]);
      setShowOnWebsite(false);
    } catch (error) {
      showAlert('Error', error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} keyboardShouldPersistTaps="handled">
      <Text style={styles.header}>Add New Product</Text>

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
        placeholder="e.g., XL, 5XL"
        value={size}
        onChangeText={setSize}
      />

      <Text style={styles.label}>Purchase Price (optional)</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g., 500"
        value={purchasePrice}
        onChangeText={setPurchasePrice}
        keyboardType="numeric"
      />

      <Text style={styles.label}>Selling Price *</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g., 800"
        value={sellingPrice}
        onChangeText={setSellingPrice}
        keyboardType="numeric"
      />

      <Text style={styles.label}>Stock Quantity *</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g., 10"
        value={stock}
        onChangeText={setStock}
        keyboardType="numeric"
      />

      {/* Website sync section */}
      <View style={styles.websiteSection}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Show on MZ Website</Text>
            <Text style={styles.sectionHint}>Tick this to publish this product to the customer website.</Text>
          </View>
          <Switch
            value={showOnWebsite}
            onValueChange={setShowOnWebsite}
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

      <TouchableOpacity style={[styles.button, saving && { opacity: 0.7 }]} onPress={handleAddProduct} disabled={saving}>
        <Text style={styles.buttonText}>{saving ? 'Saving...' : 'Add Product'}</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.button, styles.secondaryButton]}
        onPress={() => navigation.navigate('Billing')}
      >
        <Text style={styles.buttonText}>Go to Billing</Text>
      </TouchableOpacity>
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    width: '100%',
  },
  contentContainer: {
    padding: 20,
    maxWidth: 800,
    alignSelf: 'center',
    width: '100%',
    paddingBottom: 40,
  },
  header: {
    ...typography.headerLarge,
    marginBottom: 20,
    marginTop: 20,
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
  button: {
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
  secondaryButton: {
    backgroundColor: colors.aloewood,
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
  sectionTitle: {
    ...typography.headerSmall,
    color: colors.darkChocolate,
    fontSize: 17,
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
