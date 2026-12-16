import { setEnrolledBatches, type StoredBatch } from './storage';

const RETRYABLE_STATUSES = new Set([500, 503]);

export async function apiFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  let attempt = 0;
  for (;;) {
    const res = await fetch(input, { ...init, credentials: 'include' });
    if (res.status === 401 && window.location.pathname !== '/auth') {
      window.location.replace('/auth');
      return new Promise<Response>(() => {});
    }
    if (!RETRYABLE_STATUSES.has(res.status) || attempt >= 2) {
      return res;
    }
    attempt += 1;
    await new Promise((r) => setTimeout(r, 400 * attempt));
  }
}

export interface ServerInfo {
  webName?: string;
  sidebarLogoUrl?: string;
  sidebarTitle?: string;
  tg_channel?: string;
  tg_username?: string;
  isDirectLoginOpen?: boolean;
  isWithoutLoginEnabled?: boolean;
  tg_bot?: string | null;
  maintenanceMode?: boolean;
}

export async function fetchServerInfo(): Promise<ServerInfo | null> {
  try {
    const res = await fetch('/api/auth/serverInfo', {
      cache: 'no-store',
      credentials: 'include',
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export async function fetchAllBatches(page: string | number = '1') {
  const res = await apiFetch(`/api/AllBatches?page=${encodeURIComponent(String(page))}`);
  if (!res.ok) throw new Error('Failed to fetch batches');
  return res.json();
}

export async function searchBatches(name: string, page = 1) {
  const res = await apiFetch(
    `/api/searchBatch?name=${encodeURIComponent(name)}&page=${page}`,
  );
  if (!res.ok) throw new Error('Failed to search batches');
  return res.json();
}

export async function fetchBatchInfo(
  batchId: string,
  type: 'details' | 'announcement',
  page?: number,
) {
  let url = `/api/BatchInfo?BatchId=${encodeURIComponent(batchId)}&Type=${encodeURIComponent(type)}`;
  if (type === 'announcement' && page !== undefined) {
    url += `&page=${page}`;
  }
  const res = await apiFetch(url);
  if (!res.ok) throw new Error('Failed to load batch details');
  return res.json();
}

export async function fetchSubjectInfo(
  batchId: string,
  subjectId: string,
  page = 1,
) {
  const res = await apiFetch(
    `/api/SubjectInfo?BatchId=${encodeURIComponent(batchId)}&SubjectId=${encodeURIComponent(subjectId)}&page=${page}`,
  );
  if (!res.ok) throw new Error('Failed to load chapters');
  return res.json();
}

export async function fetchTopicInfo(
  batchId: string,
  subjectId: string,
  topicId: string,
  contentType: string,
  page = 1,
) {
  const res = await apiFetch(
    `/api/TopicInfo?BatchId=${encodeURIComponent(batchId)}&SubjectId=${encodeURIComponent(subjectId)}&TopicId=${encodeURIComponent(topicId)}&ContentType=${encodeURIComponent(contentType)}&page=${page}`,
  );
  if (!res.ok) throw new Error('Failed to fetch content');
  return res.json();
}

export async function fetchPdfUrl(
  batchId: string,
  subjectId: string,
  pdfId: string,
  attachmentId?: string,
) {
  const params = new URLSearchParams({
    BatchId: batchId,
    SubjectId: subjectId,
    PdfId: pdfId,
  });
  if (attachmentId) params.set('AttachmentId', attachmentId);
  const res = await apiFetch(`/api/GetPdf?${params.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch PDF');
  return res.json();
}

export async function fetchTodaysSchedule(batchId: string) {
  const res = await apiFetch('/api/todays-schedule', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ batchId }),
  });
  if (!res.ok) throw new Error("Failed to get today's classes");
  return res.json();
}

export async function fetchScheduleDetails(
  batchId: string,
  subjectId: string,
  contentId: string,
) {
  const params = new URLSearchParams({
    BatchId: batchId,
    SubjectId: subjectId,
    ContentId: contentId,
  });
  const res = await apiFetch(`/api/Schedule?${params.toString()}`);
  const data = await res.json().catch(() => null);
  if (!res.ok || data?.success === false) {
    throw new Error(data?.message || 'Unable to load attachments');
  }
  return data;
}

export async function fetchWeeklySchedules(opts: {
  batchId: string;
  batchSubjectId?: string;
  startDate: string;
  endDate?: string;
  page?: number;
}) {
  const params = new URLSearchParams({
    batchId: opts.batchId,
    batchSubjectId: opts.batchSubjectId || '',
    startDate: opts.startDate,
    endDate: opts.endDate || opts.startDate,
    page: String(opts.page || 1),
  });
  const res = await apiFetch(`/api/weekly-schedules?${params.toString()}`);
  if (res.status === 404) {
    // Graceful fallback to todays-schedule if upstream doesn't expose weekly-schedules
    return fetchTodaysSchedule(opts.batchId);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.message || 'Failed to load weekly schedule');
  }
  return data;
}

export async function fetchTeacherDetails(ids: string[]) {
  if (!ids.length) return { data: [] };
  try {
    const res = await apiFetch('/api/get-user-details-list', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idsParam: ids.join(',') }),
    });
    if (!res.ok) return { data: [] };
    return res.json();
  } catch {
    return { data: [] };
  }
}

export async function fetchDppList(opts: {
  batchId: string;
  subjectSlug: string;
  topicSlug: string;
  batchSubjectId?: string;
  chapterId?: string;
  page?: number;
  limit?: number;
}) {
  if (opts.batchSubjectId && opts.chapterId) {
    try {
      const params = new URLSearchParams({
        batchId: opts.batchId,
        batchSubjectId: opts.batchSubjectId,
        chapterId: opts.chapterId,
        page: String(opts.page || 1),
        limit: String(opts.limit || 20),
      });
      const res = await apiFetch(`/api/dpp-list?${params.toString()}`);
      if (res.ok) {
        return res.json();
      }
    } catch {
      // fall through to TopicInfo dpps fallback
    }
  }
  return fetchTopicInfo(
    opts.batchId,
    opts.subjectSlug,
    opts.topicSlug,
    'dpps',
    opts.page || 1,
  );
}

export async function fetchBatchTests(batchId: string) {
  const res = await apiFetch(
    `/api/batch-tests?batchId=${encodeURIComponent(batchId)}`,
  );
  if (res.status === 404) {
    return { data: [] };
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data?.success === false) {
    throw new Error(data?.message || 'Unable to load tests');
  }
  return data;
}

export async function fetchTestInstructions(testId: string, batchId: string) {
  const params = new URLSearchParams({ testId, batchId });
  const res = await apiFetch(`/api/test-instructions?${params.toString()}`);
  const data = await res.json().catch(() => null);
  if (!res.ok || data?.success === false) {
    throw new Error(data?.message || 'Unable to load syllabus');
  }
  return data;
}

let inFlightAboutMe: Promise<{ isGuest: boolean; enrolledBatches: StoredBatch[] }> | null =
  null;

export async function syncEnrolledBatches(): Promise<{
  isGuest: boolean;
  enrolledBatches: StoredBatch[];
}> {
  if (inFlightAboutMe) return inFlightAboutMe;
  inFlightAboutMe = (async () => {
    try {
      const res = await apiFetch('/api/AboutMe', { method: 'GET' });
      if (!res.ok) throw new Error('Failed to fetch enrolled batches');
      const data = await res.json();
      if (data?.user?.userId === 'guest') {
        const local = JSON.parse(localStorage.getItem('enrolledBatches') || '[]');
        return {
          isGuest: true,
          enrolledBatches: Array.isArray(local) ? local : [],
        };
      }
      const list: StoredBatch[] = Array.isArray(data?.enrolledBatches)
        ? data.enrolledBatches
            .map((e: any) => {
              const id = String(
                typeof e === 'string' ? e : e?.batchId || e?._id || e?.id || '',
              ).trim();
              if (!id) return null;
              return {
                ...(typeof e === 'object' ? e : {}),
                batchId: id,
                name:
                  typeof e === 'string'
                    ? 'Enrolled Batch'
                    : String(e?.name || e?.batchName || 'Enrolled Batch'),
                isPurchased: e?.isPurchased === true,
              } as StoredBatch;
            })
            .filter((x: StoredBatch | null): x is StoredBatch => Boolean(x))
        : [];
      setEnrolledBatches(list);
      return { isGuest: false, enrolledBatches: list };
    } finally {
      inFlightAboutMe = null;
    }
  })();
  return inFlightAboutMe;
}

export async function enrollBatchApi(batchId: string, name: string) {
  const res = await apiFetch('/api/enrollBatch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ batchId, name }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.message || 'Failed to enroll batch');
  }
  return data;
}

export async function unenrollBatchApi(batchId: string, name: string) {
  const res = await apiFetch('/api/UnenrollBatch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ batchId, name }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.message || 'Failed to unenroll batch');
  }
  return data;
}

export async function logoutApi() {
  const res = await fetch('/api/logout', {
    method: 'POST',
    credentials: 'include',
  });
  return res.ok;
}
