import { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, RefreshControl, Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { showAlert } from '../utils/alerts';
import { colors, typography } from '../constants/theme';
import { websiteSupabase } from '../database/websiteSupabase';

export default function CategoryManager({ navigation }) {
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [parentName, setParentName] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadCategories = useCallback(async () => {
    // Try with parent_name; fallback if column doesn't exist yet
    let { data, error } = await websiteSupabase
      .from('categories')
      .select('id,name,parent_name')
      .order('name', { ascending: true });
    if (error) {
      const res = await websiteSupabase.from('categories').select('id,name').order('name', { ascending: true });
      data = res.data; error = res.error;
    }
    if (error) throw error;
    setCategories((data || []).map(c => ({ ...c, parent_name: c.parent_name || null })));
  }, []);

  useFocusEffect(useCallback(() => { loadCategories().catch(e => console.log(e)); }, [loadCategories]));

  const onRefresh = async () => {
    setRefreshing(true);
    try { await loadCategories(); } finally { setRefreshing(false); }
  };

  const addCategory = async () => {
    const trimmed = name.trim();
    if (!trimmed) { showAlert('Error', 'Please enter a category name'); return; }
    const parent = (parentName || '').trim();
    if (parent && parent.toLowerCase() === trimmed.toLowerCase()) {
      showAlert('Error', 'Category and parent cannot be the same');
      return;
    }
    setLoading(true);
    try {
      const payload = { name: trimmed };
      if (parent) payload.parent_name = parent;
      let { error } = await websiteSupabase.from('categories').insert(payload);
      if (error && parent && String(error.message || '').toLowerCase().includes('parent_name')) {
        // schema not migrated yet; add as normal category
        const retry = await websiteSupabase.from('categories').insert({ name: trimmed });
        error = retry.error;
        if (!error) {
          showAlert('Added (no subcategory yet)', `"${trimmed}" was added as a category. To enable subcategories, run the updated SQL (database/supabase-setup-one-project.sql) in Supabase.`);
          setName(''); setParentName('');
          await loadCategories();
          return;
        }
      }
      if (error) {
        const msg = String(error.message || '').toLowerCase();
        if (msg.includes('duplicate') || msg.includes('unique')) {
          showAlert('Already exists', 'This category already exists.');
          return;
        }
        throw error;
      }
      setName('');
      setParentName('');
      await loadCategories();
      showAlert('Success', parent ? `Subcategory "${trimmed}" added under "${parent}".` : `Category "${trimmed}" added.`);
    } catch (e) {
      showAlert('Error', e.message || 'Could not add category');
    } finally {
      setLoading(false);
    }
  };

  const deleteCategory = (cat) => {
    const label = cat.parent_name ? `subcategory "${cat.name}"` : `category "${cat.name}"`;
    const doDelete = async () => {
      try {
        const { error } = await websiteSupabase.from('categories').delete().eq('id', cat.id);
        if (error) throw error;
        await loadCategories();
      } catch (e) {
        showAlert('Error', e.message || 'Could not delete');
      }
    };
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (window.confirm(`Delete ${label}? Products already saved under it will NOT be deleted.`)) doDelete();
      return;
    }
    showAlert('Delete', `Delete ${label}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: doDelete },
    ]);
  };

  const parents = categories.filter(c => !c.parent_name);
  const childrenOf = (parent) => categories.filter(c => (c.parent_name || '').toLowerCase() === parent.toLowerCase());
  const topLevel = categories.filter(c => !c.parent_name);
  const orphans = categories.filter(c => c.parent_name && !topLevel.some(p => p.name.toLowerCase() === c.parent_name.toLowerCase()));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Manage Categories</Text>
      <Text style={styles.subtitle}>These categories are used on the MZ website and in the product form.</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Add category / subcategory</Text>

        <Text style={styles.label}>Category name *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Kurti, Nightwear, Shorts Set"
          value={name}
          onChangeText={setName}
        />

        <Text style={styles.label}>Parent category (optional = makes it a subcategory)</Text>
        <TextInput
          style={styles.input}
          placeholder="Leave empty for main category"
          value={parentName}
          onChangeText={setParentName}
        />
        {parents.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
            <TouchableOpacity style={[styles.chip, !parentName && styles.chipActive]} onPress={() => setParentName('')}>
              <Text style={[styles.chipText, !parentName && styles.chipTextActive]}>None (main)</Text>
            </TouchableOpacity>
            {parents.map((c) => (
              <TouchableOpacity key={c.id} style={[styles.chip, parentName === c.name && styles.chipActive]} onPress={() => setParentName(c.name)}>
                <Text style={[styles.chipText, parentName === c.name && styles.chipTextActive]}>{c.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        <TouchableOpacity style={[styles.addBtn, loading && { opacity: 0.7 }]} onPress={addCategory} disabled={loading}>
          <Text style={styles.addBtnText}>{loading ? 'Adding...' : (parentName.trim() ? '+ Add Subcategory' : '+ Add Category')}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Existing categories ({categories.length})</Text>
        {categories.length === 0 ? (
          <Text style={styles.empty}>No categories yet.</Text>
        ) : (
          <>
            {topLevel.map((cat) => (
              <View key={cat.id}>
                <View style={styles.catRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.catName}>{cat.name}</Text>
                    <Text style={styles.catMeta}>Main category</Text>
                  </View>
                  <TouchableOpacity style={styles.deleteBtn} onPress={() => deleteCategory(cat)}>
                    <Text style={styles.deleteBtnText}>Delete</Text>
                  </TouchableOpacity>
                </View>
                {childrenOf(cat.name).map((sub) => (
                  <View key={sub.id} style={[styles.catRow, styles.subRow]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.catName}>? {sub.name}</Text>
                      <Text style={styles.catMeta}>Subcategory of {cat.name}</Text>
                    </View>
                    <TouchableOpacity style={styles.deleteBtn} onPress={() => deleteCategory(sub)}>
                      <Text style={styles.deleteBtnText}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            ))}
            {orphans.map((cat) => (
              <View key={cat.id} style={[styles.catRow, styles.subRow]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.catName}>? {cat.name}</Text>
                  <Text style={styles.catMeta}>Subcategory of {cat.parent_name}</Text>
                </View>
                <TouchableOpacity style={styles.deleteBtn} onPress={() => deleteCategory(cat)}>
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
              </View>
            ))}
          </>
        )}
      </View>

      <Text style={styles.note}>
        Note: To use subcategories fully, run the updated SQL in Supabase (database/supabase-setup-one-project.sql) so the categories table has a parent_name column.
      </Text>
      <View style={{ height: 30 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 40 },
  title: { ...typography.headerLarge, marginBottom: 6 },
  subtitle: { ...typography.bodySmall, color: colors.aloewood, marginBottom: 14 },
  card: { backgroundColor: colors.white, borderRadius: 12, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: colors.milkTea },
  cardTitle: { ...typography.headerSmall, marginBottom: 10, color: colors.darkChocolate },
  label: { fontSize: 13, fontWeight: '700', color: colors.darkChocolate, marginTop: 8, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: colors.milkTea, backgroundColor: colors.white, borderRadius: 8, padding: 12, fontSize: 15, color: colors.darkChocolate },
  chipsRow: { marginTop: 8 },
  chip: { backgroundColor: '#F7EDF2', borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12, marginRight: 8, borderWidth: 1, borderColor: '#EADDE4' },
  chipActive: { backgroundColor: colors.sakura, borderColor: colors.sakura },
  chipText: { color: colors.aloewood, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: colors.white },
  addBtn: { backgroundColor: colors.sakura, padding: 14, borderRadius: 8, alignItems: 'center', marginTop: 14 },
  addBtnText: { color: colors.white, fontWeight: '700', fontSize: 15 },
  catRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F0E6EA' },
  subRow: { paddingLeft: 18, backgroundColor: '#FFF9FB' },
  catName: { fontSize: 15, fontWeight: '600', color: colors.darkChocolate },
  catMeta: { fontSize: 12, color: colors.aloewood, marginTop: 2 },
  deleteBtn: { backgroundColor: '#fff0f3', borderWidth: 1, borderColor: '#f2ccd6', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6 },
  deleteBtnText: { color: '#b23a5a', fontWeight: '600', fontSize: 12 },
  empty: { color: colors.aloewood, fontStyle: 'italic', paddingVertical: 8 },
  note: { fontSize: 12, color: colors.aloewood, lineHeight: 18, marginTop: 4, paddingHorizontal: 4 },
});
