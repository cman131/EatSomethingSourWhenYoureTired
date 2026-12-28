import { GachaItem, ShopItem } from "../../services/api";

// The preview component renders ShopItems; gacha payload items carry `id` instead of `_id` and no cost.
export const toPreviewItem = (item: GachaItem): ShopItem => ({
  _id: item.id,
  name: item.name,
  description: item.description,
  category: item.category,
  cost: 0,
  value: item.value,
  tier: item.tier ?? "entry",
  previewCss: item.previewCss,
  sortOrder: 0,
  isActive: true,
  acquisition: "gacha",
  rarity: item.rarity,
});
