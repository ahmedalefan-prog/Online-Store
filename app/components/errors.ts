"use client";
// DomainError code -> text in the UI language (Persian is the key, Arabic in lib/i18n-ar.ts). Screens that need more than a message
// (stock shortages, an existing customer to open, a refund choice) look at `error.code` / `error.details` themselves first.
import { useCallback } from "react";
import { DomainError } from "@/lib/domain/errors";
import { useSession } from "@/lib/session";

export const isDomainError = (e: unknown, code?: string): e is DomainError => e instanceof DomainError && (!code || e.code === code);

export function useErrorText() {
  const { tr, fmt } = useSession();
  return useCallback((e: unknown): string => {
    if (!(e instanceof DomainError)) return tr("خطای پیش‌بینی‌نشده؛ دوباره تلاش کنید");
    const d = e.details;
    const n = (v: unknown) => fmt.id(Number(v ?? 0));
    const money = (v: unknown) => fmt.money(Number(v ?? 0));
    switch (e.code) {
      case "insufficient_stock": return tr("موجودی کافی نیست");
      case "payment_exceeds_balance": return tr("مبلغ از باقی‌مانده بیشتر است ({remaining})", { remaining: money(d.remaining) });
      case "return_qty_exceeded": return tr("بیشتر از تعداد قابل مرجوعی است (حداکثر {max})", { max: n(d.max) });
      case "customer_required_for_credit": return tr("برای فروش نسیه مشتری را انتخاب کنید");
      case "customer_required": return tr("برای اعتبار مشتری، مشتری را انتخاب کنید");
      case "refund_required": return tr("ابتدا پرداخت‌ها را بازپرداخت کنید یا به اعتبار مشتری ببرید");
      case "refund_method_required": return tr("روش بازپرداخت را انتخاب کنید");
      case "installments_sum_mismatch": return tr("جمع اقساط ({sum}) باید برابر باقی‌مانده ({remaining}) باشد", { sum: money(d.sum), remaining: money(d.remaining) });
      case "bad_installment_count": return tr("تعداد اقساط باید بین ۱ و ۲۴ باشد");
      case "difference_note_required": return tr("برای اختلاف شمارش، یادداشت بنویسید");
      case "phone_taken": return tr("این شماره قبلاً برای مشتری دیگری ثبت شده");
      case "bad_phone": return tr("شمارهٔ تلفن معتبر نیست");
      case "barcode_taken": return tr("این بارکد برای کالای دیگری ثبت شده");
      case "bad_barcode": return tr("بارکد باید ۴ تا ۳۲ حرف یا رقم لاتین باشد");
      case "bad_pin": return tr("رمز باید دقیقاً چهار رقم باشد");
      case "no_pin": return tr("هنوز رمزی تعیین نشده است");
      case "backup_newer_format": return tr("این فایل با نسخهٔ جدیدتری از برنامه ساخته شده؛ برنامه را به‌روز کنید");
      case "backup_newer_schema":
      case "schema_too_new": return tr("این فایل از نسخهٔ جدیدتری از برنامه است؛ برنامه را به‌روز کنید");
      case "backup_checksum": return tr("فایل پشتیبان خراب یا ناقص است");
      case "reason_required": return tr("دلیل را بنویسید");
      case "order_not_new": return tr("فقط سفارش جدید این کار را می‌پذیرد");
      case "order_not_editable": return tr("فقط سفارش جدید قابل ویرایش است");
      case "order_not_delivered": return tr("فقط سفارش تحویل‌شده مرجوعی می‌پذیرد");
      case "order_cancelled": return tr("سفارش لغو شده است");
      case "order_not_found": return tr("این سفارش پیدا نشد");
      case "discount_too_large": return tr("تخفیف از مبلغ کالاها بیشتر است");
      case "total_below_paid": return tr("جمع جدید کمتر از مبلغ پرداخت‌شده است؛ ابتدا بازپرداخت کنید");
      case "no_lines": return tr("یک کالا اضافه کنید");
      case "archived_item": return tr("این کالا بایگانی شده است");
      case "already_closed": return tr("این روز قبلاً بسته شده است");
      case "future_day": return tr("روز آینده را نمی‌شود بست");
      case "bad_date": return tr("تاریخ معتبر نیست");
      case "insufficient_credit": return tr("اعتبار مشتری کافی نیست");
      case "already_void": return tr("قبلاً باطل شده است");
      case "variants_required": return tr("حداقل یک سایز و رنگ لازم است");
      case "sizes_required": return tr("حداقل یک سایز لازم است");
      case "out_of_range":
      case "not_integer": return tr("عدد واردشده معتبر نیست");
      case "zero_adjustment": return tr("تغییری برای ثبت وجود ندارد");
      default:
        if (e.code.startsWith("backup_")) return tr("این فایل، فایل پشتیبان معتبر این برنامه نیست");
        return tr("انجام نشد؛ دوباره تلاش کنید");
    }
  }, [tr, fmt]);
}
