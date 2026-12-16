// The outbox: readings that the user saved without a network. Browser only (IndexedDB).
// Each entry keeps the form fields, also the photos as Blobs, and the id of the user.

const DB_NAME = "energy-outbox";
const STORE = "readings";

export type OutboxEntry = {
  id?: number;
  userId: number;
  createdAt: number;
  fields: [string, string | Blob][];
};

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, {
        keyPath: "id",
        autoIncrement: true,
      });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function addToOutbox(userId: number, data: FormData) {
  const fields: [string, string | Blob][] = [];
  for (const [name, value] of data) {
    // An empty file input gives an empty File. It is not necessary.
    if (value instanceof File && value.size === 0) continue;
    fields.push([name, value]);
  }
  const entry: OutboxEntry = { userId, createdAt: Date.now(), fields };
  await run("readwrite", (store) => store.add(entry));
  window.dispatchEvent(new Event("outbox-change"));
}

export async function outboxEntries(userId: number): Promise<OutboxEntry[]> {
  const all = await run<OutboxEntry[]>("readonly", (store) => store.getAll());
  return all.filter((e) => e.userId === userId);
}

export async function removeFromOutbox(id: number) {
  await run("readwrite", (store) => store.delete(id));
  window.dispatchEvent(new Event("outbox-change"));
}

export function toFormData(entry: OutboxEntry): FormData {
  const data = new FormData();
  for (const [name, value] of entry.fields) data.append(name, value);
  return data;
}

/** True for an error of the network, not of the server. */
export function isNetworkError(error: unknown) {
  return (
    !navigator.onLine ||
    error instanceof TypeError ||
    (error instanceof Error && /fetch|network/i.test(error.message))
  );
}
