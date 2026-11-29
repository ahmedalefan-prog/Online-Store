import type { Customer, Supplier } from "../types";

export const CUSTOMERS: Customer[] = [
  { id: "c-001", name: "مریم حسینی", phone: "09121234567", city: "تهران", address: "تهران، سعادت‌آباد، خیابان سرو غربی، پلاک ۱۴", notes: "ترجیح می‌دهد سفارش‌ها با پیک ارسال شود.", credit: 0, reminders: [] },
  { id: "c-002", name: "زهرا کریمی", phone: "09351112233", city: "کرج", address: "کرج، گوهردشت، فاز ۳", credit: 0, reminders: [] },
  { id: "c-003", name: "سارا احمدی", phone: "09197654321", city: "تهران", address: "تهران، پونک، میدان همت", credit: 0, reminders: [] },
  { id: "c-004", name: "نرگس رضایی", phone: "09904567890", city: "اصفهان", address: "اصفهان، چهارباغ بالا", notes: "مشتری ثابت؛ ۶ سفارش.", credit: 0, reminders: [] },
  { id: "c-005", name: "فاطمه موسوی", phone: "09128889900", city: "قم", credit: 0, reminders: [] },
  { id: "c-006", name: "الهام صادقی", phone: "09361234500", city: "شیراز", credit: 0, reminders: [] },
  { id: "c-007", name: "مهسا نوری", phone: "09133344556", city: "اصفهان", credit: 0, reminders: [] },
  { id: "c-008", name: "الناز جعفری", phone: "09011223344", city: "تبریز", credit: 0, reminders: [] },
  { id: "c-009", name: "پریسا قاسمی", city: "تهران", credit: 0, reminders: [] },
  { id: "c-010", name: "شیدا توکلی", phone: "09124445566", city: "تهران", credit: 0, reminders: [] },
];

export const SUPPLIERS: Supplier[] = [
  { id: "s-001", name: "پوشاک آراز", phone: "09123456780", focus: "مانتو و شلوار" },
  { id: "s-002", name: "شال و روسری نگین", phone: "09351239988", focus: "شال و روسری" },
  { id: "s-003", name: "کفش ملیکا", phone: "09127778800", focus: "کفش" },
];
