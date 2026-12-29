import { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { storage } from '../database/storageAdapter.cloud';
import { showAlert } from '../utils/alerts';
import { colors, typography } from '../constants/theme';
import { fetchWebsiteCategories, syncProductToWebsite } from '../services/websiteCatalogSync';
import VariantEditor, { summarizeVariants } from '../components/VariantEditor';

export default function AddProduct({ navigation }) {
  const [baseName, setBaseName] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [stock, setStock] = useState('');

  // Website/catalog fields (single source of truth)
  const [showOnWebsite, setShowOnWebsite] = useState(false);
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [mrp, setMrp] = useState('');
  const [description, setDescription] = useState('');
  const [variants, setVariants] = useState([]);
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
      console.log('Could not load website categories:', e?.message || e);
    }
  };

  const generateSKU = (summary) => {
    const base = baseName.substring(0, 3).toUpperCase() || 'PRD';
    const col = (summary.color || 'NA').split(',')[0].trim().substring(0, 3).toUpperCase();
    const sz = (summary.size || 'NA').split(',')[0].trim().toUpperCase();
    return `${base}-${col}-${sz}-${Date.now()}`;
  };

  const handleAddProduct = async () => {
    if (!baseName || !stock) {
      showAlert('Error', 'Please fill Name and Stock');
      return;
    }
    const summary = summarizeVariants(variants);
    const valid = summary.variants.some(v => v.color && v.sizes.length && v.sizes.every(s => s.price > 0));
    if (!valid) {
      showAlert('Error', 'Please add at least one Colour with a Size and Price');
      return;
    }
    if (showOnWebsite && !category.trim()) {
      showAlert('Error', 'Please select/enter a Category for the website');
      return;
    }

    const sku = generateSKU(summary);
    const finalMrp = mrp === '' ? null : parseFloat(mrp);
    const finalDescription = description.trim() || baseName.trim();
    const finalStock = parseInt(stock, 10) || 0;

    setSaving(true);
    try {
      const result = await storage.insertProduct({
        base_name: baseName.trim(),
        color: summary.color,
        size: summary.size,
        sku,
        purchase_price: parseFloat(purchasePrice) || 0,
        selling_price: summary.sellingPrice,
        current_stock: finalStock,
        // website fields (single source of truth)
        show_on_website: showOnWebsite,
        category: category.trim(),
        subcategory: subcategory.trim(),
        mrp: Number.isFinite(finalMrp) ? finalMrp : null,
        sizes: summary.sizes,
        colors: summary.colors,
        variants: summary.variants,
        image_urls: summary.imageUrls,
        description: finalDescription,
      });

      const savedId = result?.lastInsertRowId || result?.data?.id;
      let websiteMessage = '';
      if (savedId) {
        try {
          const productForSync = {
            id: savedId,
            base_name: baseName.trim(),
            color: summary.color,
            size: summary.size,
            selling_price: summary.sellingPrice,
            mrp: Number.isFinite(finalMrp) ? finalMrp : null,
            category: category.trim(),
            subcategory: subcategory.trim(),
            sizes: summary.sizes,
            colors: summary.colors,
            variants: summary.variants,
            image_urls: summary.imageUrls,
            description: finalDescription,
            show_on_website: showOnWebsite,
            website_product_id: null,
            current_stock: finalStock,
          };
          const syncResult = await syncProductToWebsite(productForSync, async (websiteProductId) => {
            try { await storage.updateProduct(savedId, { website_product_id: websiteProductId }); }
            catch (e) { console.log('Could not save website_product_id locally:', e?.message || e); }
          });
          if (syncResult?.synced) websiteMessage = '\n\n✅ Also published to MZ website.';
          else if (syncResult?.reason === 'missing_website_columns') websiteMessage = '\n\n⚠️ Saved in stock manager. Run the variants SQL in your Supabase (SQL Editor) to enable website-sync tracking.';
          else if (showOnWebsite && syncResult?.skipped) websiteMessage = `\n\n⚠️ Saved in stock manager, but website sync was skipped (${syncResult.reason || 'unknown'}).`;
        } catch (syncErr) {
          websiteMessage = `\n\n⚠️ Saved in stock manager, but website sync failed: ${syncErr.message}`;
        }
      }

      showAlert('Success', `${baseName.trim()} added!${websiteMessage}`);

      // Clear form
      setBaseName('');
      setPurchasePrice('');
      setStock('');
      setCategory('');
      setSubcategory('');
      setMrp('');
      setDescription('');
      setVariants([]);
      setShowOnWebsite(false);
    } catch (error) {
      showAlert('Error', error.message);
    } finally {
      setSaving(false);
    }
  };

  const mainCategories = (websiteCategories || []).filter(c => !c.parent_name);
  const subCategories = (websiteCategories || []).filter(
    c => c.parent_name && category && c.parent_name.toLowerCase() === category.toLowerCase()
  );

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

      <Text style={styles.label}>Category {showOnWebsite ? '*' : '(for website)'}</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g., Nightwear / Kurti / Co-ord Set"
        value={category}
        onChangeText={setCategory}
      />
      {mainCategories.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
          {mainCategories.map((c) => (
            <TouchableOpacity
              key={c.id}
              style={[styles.chip, category === c.name && styles.chipActive]}
              onPress={() => { setCategory(c.name); setSubcategory(''); }}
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
      {subCategories.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
          {subCategories.map((c) => (
            <TouchableOpacity
              key={c.id}
              style={[styles.chip, subcategory === c.name && styles.chipActive]}
              onPress={() => setSubcategory(c.name)}
            >
              <Text style={[styles.chipText, subcategory === c.name && styles.chipTextActive]}>{c.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <Text style={styles.label}>Purchase Price (optional)</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g., 500"
        value={purchasePrice}
        onChangeText={setPurchasePrice}
        keyboardType="numeric"
      />

      <Text style={styles.label}>MRP (optional - original price shown struck through)</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g., 499"
        value={mrp}
        onChangeText={setMrp}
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

      <Text style={styles.label}>Description (optional - defaults to Product Name)</Text>
      <TextInput
        style={[styles.input, styles.multiline]}
        placeholder="Fabric, fit, details..."
        value={description}
        onChangeText={setDescription}
        multiline
      />

      <VariantEditor value={variants} onChange={setVariants} />

      <View style={styles.websiteSection}>
        <TouchableOpacity
          style={[styles.websiteButton, showOnWebsite && styles.websiteButtonActive]}
          onPress={() => setShowOnWebsite(!showOnWebsite)}
        >
          <Text style={[styles.websiteButtonText, showOnWebsite && styles.websiteButtonTextActive]}>
            {showOnWebsite ? '🌐 Show on MZ Website: ON' : '🌐 Show on MZ Website: OFF'}
          </Text>
        </TouchableOpacity>
        <Text style={styles.sectionHint}>
          {showOnWebsite
            ? 'This product and all its colour/size/price variants will be published on the MZ website.'
            : 'Tap to publish this product on the customer website.'}
        </Text>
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
  websiteButton: {
    backgroundColor: '#F7EDF2',
    borderWidth: 1,
    borderColor: '#EADDE4',
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  websiteButtonActive: {
    backgroundColor: colors.sakura,
    borderColor: colors.sakura,
  },
  websiteButtonText: {
    color: colors.aloewood,
    fontSize: 15,
    fontWeight: '700',
  },
  websiteButtonTextActive: {
    color: colors.white,
  },
  sectionHint: {
    ...typography.bodySmall,
    marginTop: 8,
    color: colors.aloewood,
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
});
