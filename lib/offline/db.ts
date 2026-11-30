import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { OfflineQueueItem } from "@/lib/types";

interface FarmBookDB extends DBSchema {
  offline_queue: {
    key: string;
    value: OfflineQueueItem & {
      userId?: string;
      businessId?: string;
      quarantined?: boolean;
    };
    indexes: { "by-created": number; "by-scope": string };
  };
  cache: {
    key: string;
    value: { key: string; data: unknown; updatedAt: number };
  };
  meta: {
    key: string;
    value: { key: string; userId?: string; businessId?: string };
  };
}

const DB_NAME = "farm-book";
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<FarmBookDB>> | null = null;

export function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<FarmBookDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (!db.objectStoreNames.contains("offline_queue")) {
          const queueStore = db.createObjectStore("offline_queue", {
            keyPath: "id",
          });
          queueStore.createIndex("by-created", "createdAt");
          queueStore.createIndex("by-scope", "businessId");
        } else if (oldVersion < 2) {
          const store = db
            .transaction("offline_queue", "readwrite")
            .objectStore("offline_queue");
          if (!store.indexNames.contains("by-scope")) {
            // recreate not possible mid-upgrade easily — skip
          }
        }
        if (!db.objectStoreNames.contains("cache")) {
          db.createObjectStore("cache", { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "key" });
        }
      },
    });
  }
  return dbPromise;
}

export async function setOfflineScope(userId: string, businessId: string) {
  const db = await getDB();
  await db.put("meta", { key: "scope", userId, businessId });

  // Quarantine foreign queue items
  const items = await db.getAll("offline_queue");
  for (const item of items) {
    if (
      item.userId &&
      item.businessId &&
      (item.userId !== userId || item.businessId !== businessId)
    ) {
      await db.put("offline_queue", { ...item, quarantined: true });
    }
  }
}

export async function enqueueOfflineAction(
  item: Omit<OfflineQueueItem, "createdAt" | "retries"> & {
    userId?: string;
    businessId?: string;
  }
): Promise<void> {
  const db = await getDB();
  const scope = await db.get("meta", "scope");
  await db.put("offline_queue", {
    ...item,
    userId: item.userId ?? scope?.userId,
    businessId: item.businessId ?? scope?.businessId,
    createdAt: Date.now(),
    retries: 0,
  });
}

export async function getOfflineQueue(): Promise<OfflineQueueItem[]> {
  const db = await getDB();
  const scope = await db.get("meta", "scope");
  const all = await db.getAllFromIndex("offline_queue", "by-created");
  return all.filter(
    (i) =>
      !i.quarantined &&
      (!scope?.userId ||
        !i.userId ||
        (i.userId === scope.userId && i.businessId === scope.businessId))
  );
}

export async function removeFromQueue(id: string): Promise<void> {
  const db = await getDB();
  await db.delete("offline_queue", id);
}

export async function incrementRetry(id: string): Promise<void> {
  const db = await getDB();
  const item = await db.get("offline_queue", id);
  if (item) {
    await db.put("offline_queue", { ...item, retries: item.retries + 1 });
  }
}

export async function setCache(key: string, data: unknown): Promise<void> {
  const db = await getDB();
  await db.put("cache", { key, data, updatedAt: Date.now() });
}

export async function getCache<T>(key: string): Promise<T | null> {
  const db = await getDB();
  const entry = await db.get("cache", key);
  return entry ? (entry.data as T) : null;
}

export async function clearCache(key: string): Promise<void> {
  const db = await getDB();
  await db.delete("cache", key);
}

export async function clearUserOfflineData(): Promise<void> {
  const db = await getDB();
  const items = await db.getAll("offline_queue");
  for (const item of items) {
    await db.delete("offline_queue", item.id);
  }
  const caches = await db.getAll("cache");
  for (const c of caches) {
    await db.delete("cache", c.key);
  }
  await db.delete("meta", "scope");
}
