import type {
  AnalysisPlanConfig,
  LiteratureScopeConfig,
  ReferenceDocumentItem,
  StudyType,
  VariableSelection,
} from "@/types/research";

export interface SavedResearchDraft {
  title: string;
  studyType: StudyType | "";
  question: string;
  domain: string;
  customDomain: string;
  objectives: string[];
  instructions: string;
  uploadOwnData: boolean;
  selectedSheet: string | null;
  variables: VariableSelection;
  literatureScope: LiteratureScopeConfig;
  analysisPlan: AnalysisPlanConfig;
  savedAt: string;
  tabularFileMeta: { name: string; size: number; type: string } | null;
  referenceFilesMeta: Array<ReferenceDocumentItem & { mimeType: string }>;
}

const DRAFT_STORAGE_KEY = "rg-new-research-draft-v1";
const DB_NAME = "rg-draft-files-db";
const STORE_NAME = "files";

function openFilesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putFileInDb(key: string, file: File): Promise<void> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(file, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function getFileFromDb(key: string): Promise<File | null> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as File | undefined) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function clearFilesDb(): Promise<void> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function saveResearchDraft(
  draft: SavedResearchDraft,
  tabularFile: File | null,
  referenceFiles: Array<{ id: string; file: File }>
): Promise<{ filesSaved: boolean }> {
  window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));

  let filesSaved = true;
  try {
    await clearFilesDb();
    if (tabularFile) {
      await putFileInDb("tabular", tabularFile);
    }
    for (const ref of referenceFiles) {
      await putFileInDb(`ref:${ref.id}`, ref.file);
    }
  } catch {
    filesSaved = false;
  }

  return { filesSaved };
}

export async function loadResearchDraft(): Promise<{
  draft: SavedResearchDraft | null;
  tabularFile: File | null;
  referenceFiles: Array<{ id: string; file: File }>;
  filesMissing: boolean;
}> {
  const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
  if (!raw) {
    return { draft: null, tabularFile: null, referenceFiles: [], filesMissing: false };
  }

  let draft: SavedResearchDraft;
  try {
    draft = JSON.parse(raw) as SavedResearchDraft;
  } catch {
    return { draft: null, tabularFile: null, referenceFiles: [], filesMissing: false };
  }

  let tabularFile: File | null = null;
  const referenceFiles: Array<{ id: string; file: File }> = [];
  let filesMissing = false;

  try {
    if (draft.tabularFileMeta) {
      tabularFile = await getFileFromDb("tabular");
      if (!tabularFile) filesMissing = true;
    }
    for (const refMeta of draft.referenceFilesMeta ?? []) {
      const f = await getFileFromDb(`ref:${refMeta.id}`);
      if (f) {
        referenceFiles.push({ id: refMeta.id, file: f });
      } else {
        filesMissing = true;
      }
    }
  } catch {
    if (draft.tabularFileMeta || (draft.referenceFilesMeta?.length ?? 0) > 0) {
      filesMissing = true;
    }
  }

  return { draft, tabularFile, referenceFiles, filesMissing };
}
