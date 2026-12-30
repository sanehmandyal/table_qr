import { useState } from "react";
import { apiFetch, formatMoney } from "../../lib/api";
import { Edit2, Plus, Star, Trash2, Upload } from "lucide-react";

const PRESET_CATEGORIES = [
  "Starters",
  "Main Course",
  "Indian Food",
  "Chinese",
  "South Indian",
  "Fast Food",
  "Snacks",
  "Beverages",
  "Desserts",
];

const EMPTY_FORM = {
  id: null,
  categoryId: "",
  name: "",
  description: "",
  priceRupees: "",
  dietary: "veg",
  prepTimeMinutes: 15,
  isPopular: false,
  isRecommended: false,
  isAvailable: true,
  imageUrl: "",
  variants: [],
  addons: [],
};

export function MenuTab({ categories, items, currency, onReload, notify }) {
  const [newCategoryName, setNewCategoryName] = useState("");
  const [form, setForm] = useState({
    ...EMPTY_FORM,
    categoryId: categories[0]?.id || "",
  });
  const [saving, setSaving] = useState(false);

  async function createCategory(name) {
    if (!name.trim()) return;
    const { ok, data } = await apiFetch("/api/manager/menu", {
      method: "POST",
      body: JSON.stringify({ type: "category", name: name.trim() }),
    });
    if (!ok) notify(data.error || "Could not create category");
    else {
      setNewCategoryName("");
      onReload();
    }
  }

  async function renameCategory(cat) {
    const name = window.prompt("New category name:", cat.name);
    if (!name || name.trim() === cat.name) return;
    const { ok, data } = await apiFetch(`/api/manager/menu/categories/${cat.id}`, {
      method: "PATCH",
      body: JSON.stringify({ name: name.trim() }),
    });
    if (!ok) notify(data.error);
    else onReload();
  }

  async function deleteCategory(catId) {
    const { ok, data } = await apiFetch(`/api/manager/menu/categories/${catId}`, {
      method: "DELETE",
    });
    if (!ok) notify(data.error || "Could not delete category");
    else onReload();
  }

  async function uploadDishImage(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const { ok, data } = await apiFetch("/api/manager/menu/upload", {
      method: "POST",
      body: fd,
    });
    if (!ok) notify(data.error || "Upload failed");
    else {
      setForm((prev) => ({ ...prev, imageUrl: data.url }));
      notify("Dish image uploaded.");
    }
  }

  async function saveDish(e) {
    e.preventDefault();
    const catId = form.categoryId || categories[0]?.id;
    if (!catId) {
      notify("Create a category first.");
      return;
    }
    setSaving(true);
    const payload = {
      categoryId: catId,
      name: form.name.trim(),
      description: form.description.trim() || null,
      basePricePaise: Math.round(Number(form.priceRupees) * 100),
      dietary: form.dietary,
      prepTimeMinutes: Number(form.prepTimeMinutes || 15),
      isPopular: Boolean(form.isPopular),
      isRecommended: Boolean(form.isRecommended),
      isAvailable: Boolean(form.isAvailable),
      imageUrl: form.imageUrl || null,
      variants: form.variants
        .filter((v) => v.name.trim())
        .map((v) => ({
          name: v.name.trim(),
          priceDeltaPaise: Math.round(Number(v.priceDeltaRupees || 0) * 100),
        })),
      addons: form.addons
        .filter((a) => a.name.trim())
        .map((a) => ({
          name: a.name.trim(),
          pricePaise: Math.round(Number(a.priceRupees || 0) * 100),
        })),
    };

    const { ok, data } = form.id
      ? await apiFetch(`/api/manager/menu/items/${form.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        })
      : await apiFetch("/api/manager/menu", {
          method: "POST",
          body: JSON.stringify(payload),
        });

    setSaving(false);
    if (!ok) notify(data.error || "Failed to save dish");
    else {
      notify(form.id ? "Dish updated." : "Dish added.");
      setForm({ ...EMPTY_FORM, categoryId: categories[0]?.id || "" });
      onReload();
    }
  }

  function startEdit(item) {
    setForm({
      id: item.id,
      categoryId: item.categoryId,
      name: item.name,
      description: item.description || "",
      priceRupees: String((item.basePricePaise || 0) / 100),
      dietary: item.dietary || "veg",
      prepTimeMinutes: item.prepTimeMinutes || 15,
      isPopular: Boolean(item.isPopular),
      isRecommended: Boolean(item.isRecommended),
      isAvailable: item.isAvailable !== false,
      imageUrl: item.imageUrl || "",
      variants: (item.variants || []).map((v) => ({
        name: v.name,
        priceDeltaRupees: String((v.priceDeltaPaise || 0) / 100),
      })),
      addons: (item.addons || []).map((a) => ({
        name: a.name,
        priceRupees: String((a.pricePaise || 0) / 100),
      })),
    });
  }

  async function toggleStock(item) {
    await apiFetch(`/api/manager/menu/items/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isAvailable: !item.isAvailable }),
    });
    onReload();
  }

  async function deleteDish(id) {
    if (!window.confirm("Delete this dish?")) return;
    await apiFetch(`/api/manager/menu/items/${id}`, { method: "DELETE" });
    onReload();
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 space-y-6">
        {/* Categories */}
        <div className="rounded-2xl bg-white border border-[#171412]/15 p-4 sm:p-5 space-y-3 overflow-hidden">
          <h3 className="font-bold text-sm">Menu Categories</h3>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="e.g. Starters, Main Course"
              className="min-w-0 flex-1 rounded-lg border border-[#171412]/25 px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => createCategory(newCategoryName)}
              className="w-full sm:w-auto rounded-lg bg-[#171412] px-4 py-2 text-xs font-semibold text-white shrink-0"
            >
              Add
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {PRESET_CATEGORIES.filter(
              (p) => !categories.some((c) => c.name.toLowerCase() === p.toLowerCase())
            ).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => createCategory(preset)}
                className="rounded-full border border-[#171412]/20 px-2.5 py-0.5 text-[11px] hover:bg-[#EFE8DA]"
              >
                + {preset}
              </button>
            ))}
          </div>

          <div className="divide-y divide-[#171412]/10 pt-2">
            {categories.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2 text-sm">
                <span className="font-medium">{c.name}</span>
                <div className="flex gap-2">
                  <button onClick={() => renameCategory(c)} className="text-xs text-[#171412]/60 hover:text-[#171412]">
                    Rename
                  </button>
                  <button onClick={() => deleteCategory(c.id)} className="text-xs text-[#C8432B]">
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Add / Edit Dish Form */}
        <form onSubmit={saveDish} className="rounded-2xl bg-white border border-[#171412]/15 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm">{form.id ? "Edit Dish" : "Add Menu Item"}</h3>
            {form.id && (
              <button
                type="button"
                onClick={() => setForm({ ...EMPTY_FORM, categoryId: categories[0]?.id || "" })}
                className="text-xs text-[#C8432B]"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#171412]/70 mb-1">
              Category
            </label>
            <select
              value={form.categoryId || categories[0]?.id || ""}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              className="w-full rounded-lg border border-[#171412]/25 px-3 py-2 text-sm bg-white"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#171412]/70 mb-1">
              Dish Name
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Paneer Butter Masala"
              className="w-full rounded-lg border border-[#171412]/25 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#171412]/70 mb-1">
              Description (optional)
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Rich tomato-cashew gravy with grilled cottage cheese..."
              className="w-full rounded-lg border border-[#171412]/25 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold text-[#171412]/70 mb-1">
                Price (₹)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={form.priceRupees}
                onChange={(e) => setForm({ ...form, priceRupees: e.target.value })}
                placeholder="e.g. 280"
                className="w-full rounded-lg border border-[#171412]/25 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171412]/70 mb-1">
                Dietary Type
              </label>
              <select
                value={form.dietary}
                onChange={(e) => setForm({ ...form, dietary: e.target.value })}
                className="w-full rounded-lg border border-[#171412]/25 px-2 py-2 text-sm bg-white"
              >
                <option value="veg">Veg</option>
                <option value="non_veg">Non-Veg</option>
                <option value="vegan">Vegan</option>
                <option value="egg">Egg</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#171412]/70 mb-1">
                Prep Time (Mins)
              </label>
              <input
                type="number"
                min="1"
                max="180"
                value={form.prepTimeMinutes}
                onChange={(e) => setForm({ ...form, prepTimeMinutes: e.target.value })}
                placeholder="15"
                className="w-full rounded-lg border border-[#171412]/25 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs font-medium">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={form.isPopular}
                onChange={(e) => setForm({ ...form, isPopular: e.target.checked })}
              />
              Popular
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={form.isRecommended}
                onChange={(e) => setForm({ ...form, isRecommended: e.target.checked })}
              />
              Chef Recommended
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={form.isAvailable}
                onChange={(e) => setForm({ ...form, isAvailable: e.target.checked })}
              />
              Available
            </label>
          </div>

          {/* Image Upload */}
          <div className="flex items-center gap-3">
            {form.imageUrl && (
              <img src={form.imageUrl} alt="Dish" className="h-12 w-12 rounded-lg object-cover" />
            )}
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8432B] cursor-pointer">
              <Upload className="h-3.5 w-3.5" /> Upload Dish Image
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={uploadDishImage} />
            </label>
          </div>

          {/* Variants */}
          <div className="space-y-2 pt-2 border-t">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Variants (e.g. Small / Medium / Large)</span>
              <button
                type="button"
                onClick={() =>
                  setForm({ ...form, variants: [...form.variants, { name: "", priceDeltaRupees: "0" }] })
                }
                className="text-[#C8432B] inline-flex items-center gap-1"
              >
                <Plus className="h-3 w-3" /> Add Variant
              </button>
            </div>
            {form.variants.map((v, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Size (e.g. Large)"
                  value={v.name}
                  onChange={(e) => {
                    const next = [...form.variants];
                    next[idx].name = e.target.value;
                    setForm({ ...form, variants: next });
                  }}
                  className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  placeholder="+₹"
                  value={v.priceDeltaRupees}
                  onChange={(e) => {
                    const next = [...form.variants];
                    next[idx].priceDeltaRupees = e.target.value;
                    setForm({ ...form, variants: next });
                  }}
                  className="w-20 rounded-lg border px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm({ ...form, variants: form.variants.filter((_, i) => i !== idx) })
                  }
                  className="text-xs text-[#C8432B]"
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          {/* Add-ons */}
          <div className="space-y-2 pt-2 border-t">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Extras &amp; Toppings</span>
              <button
                type="button"
                onClick={() =>
                  setForm({ ...form, addons: [...form.addons, { name: "", priceRupees: "30" }] })
                }
                className="text-[#C8432B] inline-flex items-center gap-1"
              >
                <Plus className="h-3 w-3" /> Add Extra
              </button>
            </div>
            {form.addons.map((a, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Extra (e.g. Extra Cheese)"
                  value={a.name}
                  onChange={(e) => {
                    const next = [...form.addons];
                    next[idx].name = e.target.value;
                    setForm({ ...form, addons: next });
                  }}
                  className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  placeholder="₹"
                  value={a.priceRupees}
                  onChange={(e) => {
                    const next = [...form.addons];
                    next[idx].priceRupees = e.target.value;
                    setForm({ ...form, addons: next });
                  }}
                  className="w-20 rounded-lg border px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setForm({ ...form, addons: form.addons.filter((_, i) => i !== idx) })}
                  className="text-xs text-[#C8432B]"
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-[#C8432B] py-2.5 text-xs font-semibold text-white"
          >
            {saving ? "Saving..." : form.id ? "Update Dish" : "Add Dish"}
          </button>
        </form>
      </div>

      {/* Dish List */}
      <div className="lg:col-span-7 space-y-3">
        {items.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#171412]/15 p-10 text-center text-sm text-[#171412]/60">
            No dishes yet. Create a category and add your first dish.
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white border border-[#171412]/15 p-4"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt={item.name} className="h-14 w-14 rounded-lg object-cover shrink-0" />
                ) : (
                  <div className="h-14 w-14 rounded-lg bg-[#EFE8DA] flex items-center justify-center text-[10px] text-[#171412]/50 shrink-0">
                    No Photo
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="font-semibold break-words leading-snug">{item.name}</p>
                    {item.isPopular && <Star className="h-3.5 w-3.5 text-[#B08D57] fill-[#B08D57] shrink-0" />}
                  </div>
                  <p className="text-xs text-[#171412]/60">
                    {formatMoney(item.basePricePaise, currency)} • {item.dietary} • {item.prepTimeMinutes || 15}m
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => toggleStock(item)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    item.isAvailable
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-rose-50 text-rose-700 border border-rose-200"
                  }`}
                >
                  {item.isAvailable ? "In Stock" : "Out of Stock"}
                </button>
                <button
                  onClick={() => startEdit(item)}
                  className="rounded-lg border border-[#171412]/20 p-2 text-xs"
                  title="Edit Dish"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => deleteDish(item.id)}
                  className="rounded-lg border border-[#171412]/20 p-2 text-xs text-[#C8432B]"
                  title="Delete Dish"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
