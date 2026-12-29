import React, { useEffect, useRef, useState } from 'react';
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

// Convert stored colour-first variants into size-first editor groups
const groupsFromVariants = (variants = []) => {
  const order = [];
  const map = new Map();
  (variants || []).forEach(v => {
    (v?.sizes || []).forEach(s => {
      const size = String(s?.size ?? '').trim();
      if (!size) return;
      if (!map.has(size)) { map.set(size, []); order.push(size); }
      map.get(size).push({
        key: makeKey(),
        color: String(v?.color ?? '').trim(),
        price: s?.price === undefined || s?.price === null ? '' : String(s.price),
        imageUrl: v?.imageUrl || '',
      });
    });
  });
  return order.map(size => ({ key: makeKey(), size, colors: map.get(size) }));
};

// Convert size-first editor groups back into colour-first variants for storage/website
const variantsFromGroups = (groups = []) => {
  const order = [];
  const byColor = new Map();
  (groups || []).forEach(g => {
    const size = String(g?.size ?? '').trim();
    if (!size) return;
    (g?.colors || []).forEach(c => {
      const color = String(c?.color ?? '').trim();
      if (!color) return;
      if (!byColor.has(color)) {
        byColor.set(color, { key: makeKey(), color, imageUrl: c?.imageUrl || '', sizes: [] });
        order.push(color);
      }
      const v = byColor.get(color);
      if (c?.imageUrl && !v.imageUrl) v.imageUrl = c.imageUrl;
      v.sizes.push({ key: makeKey(), size, price: c?.price ?? '' });
    });
  });
  return order.map(color => byColor.get(color));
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
  const [groups, setGroups] = useState(() => groupsFromVariants(value));
  const emittedRef = useRef(value);

  // Re-sync only when parent replaces value externally (e.g. loading Edit Product)
  useEffect(() => {
    if (value !== emittedRef.current) {
      emittedRef.current = value;
      setGroups(groupsFromVariants(value));
    }
  }, [value]);

  const commit = (next) => {
    setGroups(next);
    const out = variantsFromGroups(next);
    emittedRef.current = out;
    onChange(out);
  };

  const addSize = () => {
    commit([...groups, { key: makeKey(), size: '', colors: [] }]);
  };

  const removeSize = (key) => {
    commit(groups.filter(g => g.key !== key));
  };

  const setSizeName = (key, text) => {
    commit(groups.map(g => g.key === key ? { ...g, size: text } : g));
  };

  const addColorRow = (groupKey) => {
    commit(groups.map(g => g.key === groupKey
      ? { ...g, colors: [...g.colors, { key: makeKey(), color: '', price: '', imageUrl: '' }] }
      : g));
  };

  const removeColorRow = (groupKey, rowKey) => {
    commit(groups.map(g => g.key === groupKey
      ? { ...g, colors: g.colors.filter(c => c.key !== rowKey) }
      : g));
  };

  const setColorField = (groupKey, rowKey, field, text) => {
    commit(groups.map(g => g.key === groupKey
      ? { ...g, colors: g.colors.map(c => c.key === rowKey ? { ...c, [field]: text } : c) }
      : g));
  };

  const pickColorPhoto = async (groupKey, rowKey) => {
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
          setColorField(groupKey, rowKey, 'imageUrl', url);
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
      <Text style={styles.title}>Size & Colour / Price Variants *</Text>
      <Text style={styles.hint}>Add each size first, then tap "+ Add Colour & Price" to set its colours and prices. Prices can be different for each size and colour.</Text>

      {groups.map((g, gi) => (
        <View key={g.key} style={styles.groupCard}>
          <View style={styles.groupHeader}>
            <Text style={styles.groupTitle}>Size {gi + 1}</Text>
            <TouchableOpacity onPress={() => removeSize(g.key)}>
              <Text style={styles.removeLink}>Remove size</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            style={styles.input}
            placeholder="Size name (e.g., S, M, L, XL)"
            placeholderTextColor="#a8909b"
            value={g.size}
            onChangeText={(text) => setSizeName(g.key, text)}
          />

          {g.colors.map((c) => (
            <View key={c.key} style={styles.colorBlock}>
              <View style={styles.row}>
                <TextInput
                  style={[styles.input, styles.colorInput]}
                  placeholder="Colour (e.g., CHOCOLATE)"
                  placeholderTextColor="#a8909b"
                  value={c.color}
                  onChangeText={(text) => setColorField(g.key, c.key, 'color', text)}
                />
                <TextInput
                  style={[styles.input, styles.priceInput]}
                  placeholder="Price ₹"
                  placeholderTextColor="#a8909b"
                  value={c.price}
                  onChangeText={(text) => setColorField(g.key, c.key, 'price', text)}
                  keyboardType="numeric"
                />
                <TouchableOpacity style={styles.removeRowBtn} onPress={() => removeColorRow(g.key, c.key)}>
                  <Text style={styles.removeRowText}>✕</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity style={styles.photoBtn} onPress={() => pickColorPhoto(g.key, c.key)}>
                <Text style={styles.photoBtnText}>{c.imageUrl ? '↻ Change Colour Photo' : '+ Add Colour Photo (optional)'}</Text>
              </TouchableOpacity>
              {!!c.imageUrl && (
                <Image source={{ uri: c.imageUrl }} style={styles.colorThumb} />
              )}
            </View>
          ))}

          <TouchableOpacity style={styles.addRowBtn} onPress={() => addColorRow(g.key)}>
            <Text style={styles.addRowBtnText}>+ Add Colour & Price</Text>
          </TouchableOpacity>
        </View>
      ))}

      <TouchableOpacity style={styles.addSizeBtn} onPress={addSize}>
        <Text style={styles.addSizeBtnText}>+ Add Size</Text>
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
  groupCard: {
    backgroundColor: '#FFF8FA',
    borderWidth: 1,
    borderColor: '#EADDE4',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  groupTitle: {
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
  colorBlock: {
    borderTopWidth: 1,
    borderTopColor: '#F0E2E9',
    paddingTop: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  colorInput: {
    flex: 1.4,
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
  photoBtn: {
    backgroundColor: '#F7EDF2',
    borderWidth: 1,
    borderColor: '#EADDE4',
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
    alignItems: 'center',
    marginBottom: 8,
  },
  photoBtnText: {
    color: colors.sakura,
    fontWeight: '700',
    fontSize: 12,
  },
  colorThumb: {
    width: 64,
    height: 64,
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: '#f3e8ee',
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
  addSizeBtn: {
    backgroundColor: colors.sakura,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  addSizeBtnText: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 14,
  },
});
