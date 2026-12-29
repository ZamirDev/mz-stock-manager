import React from 'react';
import { View, Text, TextInput, TouchableOpacity, Image, StyleSheet, Platform } from 'react-native';
import { colors, typography } from '../constants/theme';
import { showAlert } from '../utils/alerts';
import { uploadWebsiteImage } from '../services/websiteCatalogSync';

let keyCounter = 1;
const makeKey = () => `vk_${Date.now()}_${keyCounter++}`;

const splitList = (value) => {
  if (Array.isArray(value)) return value.map(v => String(v).trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(',').map(v => v.trim()).filter(Boolean);
  return [];
};

export const buildVariantsFromProduct = (product = {}) => {
  let raw = product.variants;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { raw = []; }
  }
  if (Array.isArray(raw) && raw.length) {
    return raw.map(v => ({
      key: makeKey(),
      color: String(v?.color ?? '').trim(),
      imageUrl: v?.image_url || '',
      sizes: (Array.isArray(v?.sizes) ? v.sizes : []).map(s => ({
        key: makeKey(),
        size: String(s?.size ?? '').trim(),
        price: s?.price === undefined || s?.price === null ? '' : String(s.price),
      })),
    }));
  }
  // Fallback for older products saved before variants existed
  const colorList = splitList(product.colors || product.color);
  const sizeList = splitList(product.sizes || product.size);
  const price = product.selling_price ?? product.price;
  const priceStr = price === undefined || price === null ? '' : String(price);
  if (!colorList.length && !sizeList.length) return [];
  return (colorList.length ? colorList : ['']).map(color => ({
    key: makeKey(),
    color,
    imageUrl: product.image_url || splitList(product.image_urls)[0] || '',
    sizes: (sizeList.length ? sizeList : ['Standard']).map(size => ({
      key: makeKey(),
      size,
      price: priceStr,
    })),
  }));
};

export const summarizeVariants = (variants = []) => {
  const clean = [];
  for (const v of variants) {
    const sizes = (v.sizes || []).map(s => ({
      size: String(s.size || '').trim(),
      price: s.price === '' || s.price === null || s.price === undefined ? 0 : (parseFloat(s.price) || 0),
    })).filter(s => s.size);
    const color = String(v.color || '').trim();
    if (color || sizes.length) clean.push({ color, image_url: v.imageUrl || null, sizes });
  }
  const prices = clean.flatMap(v => v.sizes.map(s => s.price)).filter(p => p > 0);
  const colors = [...new Set(clean.map(v => v.color).filter(Boolean))];
  const sizes = [...new Set(clean.flatMap(v => v.sizes.map(s => s.size)).filter(Boolean))];
  const imageUrls = [...new Set(clean.map(v => v.image_url).filter(Boolean))];
  return {
    variants: clean,
    colors,
    sizes,
    color: colors.join(', '),
    size: sizes.join(', '),
    sellingPrice: prices.length ? Math.min(...prices) : 0,
    imageUrls,
  };
};

export default function VariantEditor({ value = [], onChange }) {
  const update = (next) => onChange(next);

  const addColor = () => {
    update([...value, { key: makeKey(), color: '', imageUrl: '', sizes: [] }]);
  };

  const removeColor = (key) => {
    update(value.filter(v => v.key !== key));
  };

  const setColor = (key, text) => {
    update(value.map(v => v.key === key ? { ...v, color: text } : v));
  };

  const addSizeRow = (colorKey) => {
    update(value.map(v => v.key === colorKey
      ? { ...v, sizes: [...v.sizes, { key: makeKey(), size: '', price: '' }] }
      : v));
  };

  const removeSizeRow = (colorKey, rowKey) => {
    update(value.map(v => v.key === colorKey
      ? { ...v, sizes: v.sizes.filter(s => s.key !== rowKey) }
      : v));
  };

  const setSizeField = (colorKey, rowKey, field, text) => {
    update(value.map(v => v.key === colorKey
      ? { ...v, sizes: v.sizes.map(s => s.key === rowKey ? { ...s, [field]: text } : s) }
      : v));
  };

  const pickColorImage = async (colorKey) => {
    if (Platform.OS !== 'web') {
      showAlert('Not supported', 'Image upload from device is currently supported on web.');
      return;
    }
    try {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/webp';
      input.onchange = async (e) => {
        const file = (e.target.files || [])[0];
        if (!file) return;
        try {
          const url = await uploadWebsiteImage(file);
          update(value.map(v => v.key === colorKey ? { ...v, imageUrl: url } : v));
          showAlert('Success', 'Colour photo uploaded.');
        } catch (err) {
          showAlert('Upload failed', err.message || 'Could not upload image');
        } finally {
          input.value = '';
        }
      };
      input.click();
    } catch (err) {
      showAlert('Error', err.message || 'Could not open file picker');
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Colour & Size / Price Variants *</Text>
      <Text style={styles.hint}>Add each colour, then tap "+ Add Size & Price" to set sizes and their prices. Colours and prices can be different for each variant.</Text>

      {value.map((v, vi) => (
        <View key={v.key} style={styles.colorCard}>
          <View style={styles.colorHeader}>
            <Text style={styles.colorTitle}>Colour {vi + 1}</Text>
            <TouchableOpacity onPress={() => removeColor(v.key)}>
              <Text style={styles.removeLink}>Remove colour</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            style={styles.input}
            placeholder="Colour name (e.g., CHOC-BROWN)"
            placeholderTextColor="#a8909b"
            value={v.color}
            onChangeText={(text) => setColor(v.key, text)}
          />

          <TouchableOpacity style={styles.photoBtn} onPress={() => pickColorImage(v.key)}>
            <Text style={styles.photoBtnText}>{v.imageUrl ? '↻ Change Colour Photo' : '+ Add Colour Photo (optional)'}</Text>
          </TouchableOpacity>
          {!!v.imageUrl && (
            <Image source={{ uri: v.imageUrl }} style={styles.colorThumb} />
          )}

          {v.sizes.map((s) => (
            <View key={s.key} style={styles.row}>
              <TextInput
                style={[styles.input, styles.sizeInput]}
                placeholder="Size (S, M, L...)"
                placeholderTextColor="#a8909b"
                value={s.size}
                onChangeText={(text) => setSizeField(v.key, s.key, 'size', text)}
              />
              <TextInput
                style={[styles.input, styles.priceInput]}
                placeholder="Price ₹"
                placeholderTextColor="#a8909b"
                value={s.price}
                onChangeText={(text) => setSizeField(v.key, s.key, 'price', text)}
                keyboardType="numeric"
              />
              <TouchableOpacity style={styles.removeRowBtn} onPress={() => removeSizeRow(v.key, s.key)}>
                <Text style={styles.removeRowText}>✕</Text>
              </TouchableOpacity>
            </View>
          ))}

          <TouchableOpacity style={styles.addRowBtn} onPress={() => addSizeRow(v.key)}>
            <Text style={styles.addRowBtnText}>+ Add Size & Price</Text>
          </TouchableOpacity>
        </View>
      ))}

      <TouchableOpacity style={styles.addColorBtn} onPress={addColor}>
        <Text style={styles.addColorBtnText}>+ Add Colour</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 20,
    padding: 14,
    backgroundColor: colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.milkTea,
  },
  title: {
    ...typography.headerSmall,
    fontSize: 16,
    color: colors.darkChocolate,
  },
  hint: {
    ...typography.bodySmall,
    color: colors.aloewood,
    marginTop: 4,
    marginBottom: 12,
  },
  colorCard: {
    backgroundColor: '#FFF8FA',
    borderWidth: 1,
    borderColor: '#EADDE4',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  colorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  colorTitle: {
    ...typography.headerSmall,
    fontSize: 14,
    color: colors.darkChocolate,
  },
  removeLink: {
    color: '#b23a5a',
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderColor: colors.milkTea,
    backgroundColor: colors.white,
    borderRadius: 8,
    padding: 10,
    fontSize: 15,
    color: colors.darkChocolate,
    marginBottom: 8,
  },
  photoBtn: {
    backgroundColor: '#F7EDF2',
    borderWidth: 1,
    borderColor: '#EADDE4',
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
    marginBottom: 8,
  },
  photoBtnText: {
    color: colors.sakura,
    fontWeight: '700',
    fontSize: 13,
  },
  colorThumb: {
    width: 76,
    height: 76,
    borderRadius: 8,
    marginBottom: 10,
    backgroundColor: '#f3e8ee',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sizeInput: {
    flex: 1,
  },
  priceInput: {
    flex: 1,
  },
  removeRowBtn: {
    padding: 8,
    marginBottom: 8,
  },
  removeRowText: {
    color: '#b23a5a',
    fontSize: 15,
    fontWeight: '700',
  },
  addRowBtn: {
    backgroundColor: '#FFF4F7',
    borderWidth: 1,
    borderColor: '#F0C9D6',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 2,
  },
  addRowBtnText: {
    color: colors.sakura,
    fontWeight: '700',
    fontSize: 13,
  },
  addColorBtn: {
    backgroundColor: colors.sakura,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  addColorBtnText: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 14,
  },
});
