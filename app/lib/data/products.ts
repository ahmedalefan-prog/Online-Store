import type { Product, Variant } from "../types";

export const available = (v: Variant) => v.onHand - v.reserved;
/** Low = something is left but at or below the variant's threshold (sold out is a separate state). */
export const isLow = (v: Variant) => v.onHand > 0 && available(v) <= v.threshold;
export const isOut = (v: Variant) => v.onHand <= 0;
export const totalStock = (p: Product) => p.variants.reduce((s, v) => s + v.onHand, 0);
export const hasLow = (p: Product) => p.variants.some(isLow);
export const lowVariants = (products: Product[]) =>
  products.filter((p) => !p.archived).flatMap((p) => p.variants.filter(isLow));
export const findVariant = (products: Product[], id: string) => {
  const pid = id.split(":")[0];
  const product = products.find((p) => p.id === pid);
  const variant = product?.variants.find((v) => v.id === id);
  return product && variant ? { product, variant } : null;
};
export const findByBarcode = (products: Product[], code: string) => {
  for (const p of products) {
    const v = p.variants.find((x) => x.barcode === code);
    if (v) return { product: p, variant: v };
  }
  return null;
};
export const unitPriceOf = (p: Product, v: Variant) => v.priceOverride ?? p.price;
