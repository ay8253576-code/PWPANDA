export const BRAND_NAME = 'GB STUDY';
export const BRAND_LOGO_URL = '/assets/aistudio/GB_STUDY_84f9063c.jpeg';

export interface StoredBatch {
  _id?: string;
  batchId: string;
  name: string;
  batchName?: string;
  batchImage?: string;
  language?: string;
  startDate?: string;
  endDate?: string;
  batchPrice?: number;
  byName?: string;
  batchType?: string;
  isPurchased?: boolean;
}

export interface StudyHistoryItem {
  _id?: string;
  type: 'lecture' | 'note' | 'dpp-pdf' | 'dpp-quiz' | 'dpp-video';
  contentId: string;
  title: string;
  batchId?: string;
  subjectId?: string;
  subject?: string;
  url?: string;
  watchedAt: string;
  meta?: Record<string, unknown>;
}

const ENROLLED_BATCHES_KEY = 'enrolledBatches';
const SELECTED_BATCH_KEY = 'selectedBatch';
const STUDY_HISTORY_KEY = 'studyHistory';

export function getEnrolledBatches(): StoredBatch[] {
  try {
    const raw = JSON.parse(localStorage.getItem(ENROLLED_BATCHES_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => {
        if (typeof item === 'string') {
          return { batchId: item, name: 'Enrolled Batch' };
        }
        const id = String(item?.batchId || item?._id || item?.id || '').trim();
        if (!id) return null;
        return {
          ...item,
          batchId: id,
          name: String(item?.name || item?.batchName || 'Enrolled Batch'),
        } as StoredBatch;
      })
      .filter((x): x is StoredBatch => Boolean(x));
  } catch {
    return [];
  }
}

export function setEnrolledBatches(batches: StoredBatch[]): void {
  try {
    localStorage.setItem(ENROLLED_BATCHES_KEY, JSON.stringify(batches));
    window.dispatchEvent(new Event('batchesUpdated'));
  } catch {
    // ignore storage errors
  }
}

export function getSelectedBatch(): StoredBatch | null {
  try {
    const raw = JSON.parse(localStorage.getItem(SELECTED_BATCH_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.batchId || raw._id || '');
    if (!id) return null;
    return {
      ...raw,
      batchId: id,
      name: String(raw.name || raw.batchName || 'Batch'),
    };
  } catch {
    return null;
  }
}

export function setSelectedBatch(batch: StoredBatch | null): void {
  try {
    if (!batch) {
      localStorage.removeItem(SELECTED_BATCH_KEY);
    } else {
      localStorage.setItem(SELECTED_BATCH_KEY, JSON.stringify(batch));
    }
  } catch {
    // ignore
  }
}

export function getStudyHistory(): StudyHistoryItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STUDY_HISTORY_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function recordStudyHistory(
  entry: Omit<StudyHistoryItem, '_id' | 'watchedAt'>,
): void {
  if (!entry.contentId || !entry.title) return;
  try {
    const existing = getStudyHistory();
    const watchedAt = new Date().toISOString();
    const key = `${entry.type}:${entry.contentId}`;
    const updated: StudyHistoryItem[] = [
      { ...entry, _id: key, watchedAt },
      ...existing.filter(
        (item) =>
          item?.type !== entry.type || item?.contentId !== entry.contentId,
      ),
    ].slice(0, 500);
    localStorage.setItem(STUDY_HISTORY_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event('studyHistoryUpdated'));
  } catch {
    // ignore storage errors
  }
}
