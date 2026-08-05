import db from "../db";
import { amountForMonth } from "./budgets";
import { clampDayInMonth } from "./date";

// Runs inside one rw transaction so concurrent calls (e.g. React StrictMode's double
// effect invocation) are serialized by IndexedDB rather than racing on the existence check.
export async function ensureFixedTransactionsForMonth(monthKeyStr: string) {
  await db.transaction("rw", db.transactions, db.fixedItems, async () => {
    const allItems = await db.fixedItems.toArray();
    const activeItems = allItems.filter((it) => it.active && !(it.budgetCategories && it.budgetCategories.length > 0));

    for (const item of activeItems) {
      if (item.startMonth > monthKeyStr) continue;
      if (item.endMonth && item.endMonth < monthKeyStr) continue;
      if (item.id == null) continue;

      const existing = await db.transactions
        .where("fixedItemId")
        .equals(item.id)
        .filter((t) => t.date.startsWith(monthKeyStr))
        .first();
      if (existing) continue;

      const day = clampDayInMonth(monthKeyStr, item.dayOfMonth);
      const date = `${monthKeyStr}-${String(day).padStart(2, "0")}`;

      await db.transactions.add({
        date,
        type: item.type,
        amount: amountForMonth(item, monthKeyStr),
        category: item.category,
        memo: item.memo ?? item.name,
        tag: item.tag,
        isFixed: true,
        fixedItemId: item.id,
        createdAt: Date.now(),
      });
    }
  });
}
