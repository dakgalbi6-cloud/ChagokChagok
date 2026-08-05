import Dexie, { type EntityTable } from "dexie";
import type { Account, Category, FixedItem, SavingsAccount, Transaction } from "./types";

const db = new Dexie("newlywed-budget") as Dexie & {
  transactions: EntityTable<Transaction, "id">;
  fixedItems: EntityTable<FixedItem, "id">;
  accounts: EntityTable<Account, "id">;
  categories: EntityTable<Category, "id">;
  savingsAccounts: EntityTable<SavingsAccount, "id">;
};

db.version(1).stores({
  transactions: "++id, date, type, category, tag, fixedItemId, [date+type]",
  fixedItems: "++id, type, active, dayOfMonth",
  accounts: "++id, kind",
});

db.version(2).stores({
  transactions: "++id, date, type, category, tag, fixedItemId, [date+type]",
  fixedItems: "++id, type, active, dayOfMonth",
  accounts: "++id, kind",
  categories: "++id, type, order",
});

db.version(3).stores({
  transactions: "++id, date, type, category, tag, fixedItemId, [date+type]",
  fixedItems: "++id, type, active, dayOfMonth",
  accounts: "++id, kind",
  categories: "++id, type, order",
  savingsAccounts: "++id, tag, active",
});

export default db;
