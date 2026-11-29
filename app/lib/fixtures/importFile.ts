// The "chosen" Excel file of the import preview (the prototype has no real file picker).
// Template columns: name, category, size, colour, sale price, quantity, barcode (optional).
export type ImportError = "price" | "category" | "size" | "barcode";
export type ImportRow = { row: number; name: string; category: string; size: string; color: string; price: number | null; qty: number; barcode?: string; error?: ImportError; detail?: string };

export const IMPORT_FILE = { name: "products-azar-1405.xlsx", sizeKb: 12 };
export const IMPORT_ROWS: ImportRow[] = [
  { row: 2, name: "کت کتان آستردار", category: "مانتو", size: "M", color: "کرمی", price: 3_400_000, qty: 6 },
  { row: 3, name: "کت کتان آستردار", category: "مانتو", size: "L", color: "کرمی", price: 3_400_000, qty: 6 },
  { row: 4, name: "کت کتان آستردار", category: "مانتو", size: "M", color: "مشکی", price: 3_400_000, qty: 4 },
  { row: 5, name: "شلوار کتان دمپا", category: "شلوار", size: "40", color: "مشکی", price: 1_850_000, qty: 5 },
  { row: 6, name: "شلوار کتان دمپا", category: "شلوار", size: "42", color: "مشکی", price: 1_850_000, qty: 5 },
  { row: 7, name: "شال نخی طرح‌دار", category: "شال و روسری", size: "فری‌سایز", color: "سرمه‌ای", price: 520_000, qty: 10 },
  { row: 8, name: "کیف کمری", category: "کیف و اکسسوری", size: "فری‌سایز", color: "مشکی", price: null, qty: 4, error: "price" },
  { row: 9, name: "پالتو پشمی", category: "پالتو", size: "M", color: "طوسی", price: 6_900_000, qty: 3, error: "category", detail: "پالتو" },
  { row: 10, name: "بلوز ساتن", category: "بلوز", size: "XXL", color: "سفید", price: 1_250_000, qty: 5, error: "size", detail: "XXL" },
  { row: 11, name: "صندل تخت", category: "کفش", size: "38", color: "کرمی", price: 1_450_000, qty: 5, barcode: "2000000010017", error: "barcode" },
];
