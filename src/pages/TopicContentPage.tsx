import { useEffect, useState } from 'react';
import {
  ChevronRight,
  Download,
  Eye,
  NotebookPen,
  PlayCircle,
} from 'lucide-react';
import { AttachmentsModal } from '../components/AttachmentsModal';
import { toast } from '../components/Toaster';
import {
  fetchBatchInfo,
  fetchDppList,
  fetchPdfUrl,
  fetchScheduleDetails,
  fetchSubjectInfo,
  fetchTeacherDetails,
  fetchTopicInfo,
} from '../lib/api';
import { useRouter, useSearchParams } from '../lib/router';
import { recordStudyHistory } from '../lib/storage';

const TABS = [
  { label: 'Lectures', value: 'videos' },
  { label: 'DPPs', value: 'dpps' },
  { label: 'Notes', value: 'notes' },
  { label: 'DPP PDFs', value: 'DppNotes' },
  { label: 'DPP Videos', value: 'DppVideos' },
] as const;

type ContentTab = (typeof TABS)[number]['value'];

const toArr = <T,>(v: T | T[] | null | undefined): T[] =>
  Array.isArray(v) ? v : v ? [v] : [];

function extractId(v: any): string {
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (v && typeof v === 'object') return extractId(v._id || v.id);
  return '';
}

function normSlug(v: any): string {
  return String(v || '')
    .trim()
    .toLowerCase();
}

function extractList(res: any): Array<Record<string, any>> {
  return (
    [res?.data?.data, res?.data?.items, res?.data, res?.items, res].find(
      Array.isArray,
    ) || []
  );
}

function formatChapterName(slug: string): string {
  try {
    return decodeURIComponent(slug)
      .replace(/-+\d+$/, '')
      .replace(/-+/g, ' ')
      .trim()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  } catch {
    return 'Unknown';
  }
}

function formatMinutes(mins: number): string {
  const rounded = Math.max(1, Math.round(mins));
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function formatDuration(raw: any): string {
  if (typeof raw === 'number') return formatMinutes(raw / 60);
  const str = String(raw || '');
  if (/^\d+:\d{2}:\d{2}$/.test(str)) {
    const [h, m, s] = str.split(':').map(Number);
    return formatMinutes((h * 3600 + m * 60 + s) / 60);
  }
  if (/^\d{1,2}:\d{2}$/.test(str)) {
    const [m, s] = str.split(':').map(Number);
    return formatMinutes((m * 60 + s) / 60);
  }
  return str || '—';
}

function extractNotesList(item: Record<string, any>) {
  return toArr(item?.homeworkIds).flatMap((hw: any) =>
    toArr(hw?.attachmentIds).map((att: any) => ({
      id: `${hw?._id || 'note'}-${att?._id || att?.key || 'file'}`,
      title: hw?.topic || hw?.name || att?.name || 'Class Notes',
      attachment: att,
    })),
  );
}

function extractDppPdfsList(item: Record<string, any>) {
  const linked = toArr(item?.__linkedSchedules);
  const sources = [
    ...toArr(item?.homeworkIds).filter((h: any) =>
      /dpp/i.test(String(h?.topic || h?.name || h?.note || '')),
    ),
    ...toArr(item?.dppNotes),
    ...toArr(item?.dppNoteIds),
    ...toArr(item?.dppPdfs),
    ...toArr(item?.dppPDFs),
    ...toArr(item?.dpp?.homeworkIds),
    ...linked.flatMap((l: any) => [
      ...toArr(l?.homeworkIds),
      ...toArr(l?.dppNotes),
      ...toArr(l?.dppPdfs),
      ...toArr(l?.dppPDFs),
    ]),
  ];

  const collected: Array<{ id: string; title: string; attachment: any }> = [];
  sources.forEach((src: any) => {
    const hws = src?.homeworkIds ? toArr(src.homeworkIds) : [src];
    hws.forEach((hw: any) => {
      const atts = hw?.attachmentIds
        ? toArr(hw.attachmentIds)
        : hw?.attachments
          ? toArr(hw.attachments)
          : hw?.key || hw?.baseUrl
            ? [hw]
            : [];
      atts.forEach((att: any) => {
        collected.push({
          id: `${hw?._id || 'dpp-pdf'}-${att?._id || att?.key || collected.length}`,
          title: hw?.topic || hw?.name || att?.name || 'DPP PDF',
          attachment: att,
        });
      });
    });
  });

  return Array.from(
    new Map(
      collected.map((entry) => [
        String(entry?.attachment?._id || entry?.attachment?.key || entry.id),
        entry,
      ]),
    ).values(),
  );
}

function extractDppVideosList(item: Record<string, any>) {
  const all = [
    ...toArr(item?.dpp),
    ...toArr(item?.dppVideos),
    ...toArr(item?.dppVideoIds),
    ...toArr(item?.__linkedSchedules),
  ]
    .flatMap((x: any) => (x?.dppVideos ? toArr(x.dppVideos) : [x]))
    .filter(
      (x: any) =>
        x &&
        typeof x === 'object' &&
        (x.isDPPVideos ||
          x.videoDetails ||
          x.url ||
          x.urlType === 'youtube' ||
          x.urlType === 'penpencilvdo'),
    );

  return Array.from(
    new Map(
      all.map((v: any) => [
        String(v?._id || v?.videoDetails?._id || v?.url),
        v,
      ]),
    ).values(),
  );
}

function extractAttachedDppQuiz(item: Record<string, any>) {
  for (const cand of [
    ...toArr(item?.dpps),
    ...toArr(item?.dppIds),
    ...toArr(item?.exerciseIds),
  ]) {
    if (!cand || typeof cand === 'string') continue;
    const details = cand?.dppQuizDetails || cand;
    const contentEx =
      toArr(details?.content)
        .map((c: any) => c?.exerciseId)
        .find((ex: any) => ex?._id) || null;
    const testObj =
      details?.test || details?.exercise || contentEx || (details?._id ? details : null);
    const mergedTest = testObj
      ? {
          ...testObj,
          name:
            testObj?.name ||
            details?.title ||
            cand?.title ||
            'Lecture DPP',
        }
      : null;
    if (mergedTest?._id) {
      return {
        ...cand,
        dppQuizDetails: {
          ...details,
          test: mergedTest,
          scheduleId:
            details?.scheduleId || details?.batchScheduleId || item?._id,
          contentId: details?.contentId || cand?._id || mergedTest?._id,
          tag: details?.tag || 'Start',
        },
      };
    }
  }
  return null;
}

function TopicCardSkeleton({ kind }: { kind: 'lecture' | 'dpp' | 'note' }) {
  if (kind === 'lecture') {
    return (
      <article
        aria-hidden="true"
        className="overflow-hidden rounded-2xl border border-t-[6px] border-t-muted bg-background p-4"
      >
        <div className="flex items-start gap-3">
          <div className="skeleton-shimmer h-[72px] w-[72px] shrink-0 rounded-lg lg:h-[58px] lg:w-[58px]" />
          <div className="min-w-0 flex-1 space-y-3">
            <div className="skeleton-shimmer h-3 w-32 rounded" />
            <div className="skeleton-shimmer h-4 w-4/5 rounded" />
            <div className="skeleton-shimmer h-3 w-16 rounded" />
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:max-w-md sm:pl-[70px]">
          <div className="skeleton-shimmer h-9 rounded-md" />
          <div className="skeleton-shimmer h-9 rounded-md" />
        </div>
      </article>
    );
  }
  if (kind === 'dpp') {
    return (
      <article
        aria-hidden="true"
        className="rounded-2xl border bg-background p-4"
      >
        <div className="flex gap-3">
          <div className="skeleton-shimmer h-20 w-20 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-3">
            <div className="skeleton-shimmer h-3 w-24 rounded" />
            <div className="skeleton-shimmer h-4 w-full rounded" />
            <div className="skeleton-shimmer h-3 w-2/3 rounded" />
          </div>
        </div>
        <div className="skeleton-shimmer mt-3 h-9 w-full rounded-md" />
      </article>
    );
  }
  return (
    <article
      aria-hidden="true"
      className="rounded-2xl border bg-background p-3"
    >
      <div className="flex items-center gap-3">
        <div className="skeleton-shimmer h-[72px] w-[72px] shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1 space-y-3">
          <div className="skeleton-shimmer h-3 w-24 rounded" />
          <div className="skeleton-shimmer h-4 w-full rounded" />
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <div className="skeleton-shimmer h-9 flex-1 rounded-md" />
        <div className="skeleton-shimmer h-9 w-12 rounded-md" />
      </div>
    </article>
  );
}

export function TopicContentPage({
  batchId,
  subjectId,
  topicId,
}: {
  batchId: string;
  subjectId: string;
  topicId: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qBatchSubjectId = searchParams.get('batchSubjectId') || '';
  const qChapterId = searchParams.get('chapterId') || '';
  const qSubjectId = searchParams.get('subjectId') || '';
  const routeKey = `${batchId}|${subjectId}|${topicId}`;

  const [activeTab, setActiveTab] = useState<ContentTab>('videos');
  const [items, setItems] = useState<Array<Record<string, any>>>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const [chapters, setChapters] = useState<Array<Record<string, any>>>([]);
  const [chaptersLoading, setChaptersLoading] = useState(true);
  const [teacherMap, setTeacherMap] = useState<
    Record<string, { name: string; imageUrl: string }>
  >({});

  const [resolvedIds, setResolvedIds] = useState({
    routeKey: '',
    batchSubjectId: '',
    chapterId: '',
    subjectId: '',
  });

  const [modalItem, setModalItem] = useState<Record<string, any> | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState('');

  const activeIds =
    resolvedIds.routeKey === routeKey
      ? resolvedIds
      : { batchSubjectId: '', chapterId: '', subjectId: '' };
  const batchSubjectId = qBatchSubjectId || activeIds.batchSubjectId;
  const chapterId = qChapterId || activeIds.chapterId;
  const resolvedSubjectId = qSubjectId || activeIds.subjectId || subjectId;

  useEffect(() => {
    setLoading(true);
    setPage(1);
    setItems([]);
    setHasMore(true);
    setError('');
    setModalItem(null);
    setResolvedIds({
      routeKey,
      batchSubjectId: '',
      chapterId: '',
      subjectId: '',
    });
  }, [batchId, subjectId, topicId, qBatchSubjectId, qChapterId, qSubjectId, routeKey]);

  // Load All Chapters for left sidebar
  useEffect(() => {
    if (!batchId || !subjectId) return;
    let cancelled = false;
    (async () => {
      setChaptersLoading(true);
      try {
        const all: Array<Record<string, any>> = [];
        const seen = new Set<string>();
        for (let p = 1; p <= 50; p += 1) {
          const res = await fetchSubjectInfo(batchId, subjectId, p);
          const list = extractList(res);
          if (list.length === 0) break;
          const prevSize = seen.size;
          list.forEach((ch) => {
            const k = String(ch?._id || ch?.slug || '');
            if (k && !seen.has(k)) {
              seen.add(k);
              all.push(ch);
            }
          });
          if (seen.size === prevSize) break;
        }
        if (!cancelled) setChapters(all);
      } catch {
        if (!cancelled) setChapters([]);
      } finally {
        if (!cancelled) setChaptersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [batchId, subjectId]);

  // Load items for current tab & page
  useEffect(() => {
    if (!batchId || !subjectId || !topicId) return;
    let cancelled = false;

    (async () => {
      if (page === 1) setLoading(true);
      else setLoadingMore(true);
      setError('');

      try {
        let fetched: Array<Record<string, any>> = [];
        let more = false;

        if (activeTab === 'dpps') {
          if (topicId === 'all') {
            throw new Error('Open a chapter to view its DPPs.');
          }
          let bsId = batchSubjectId;
          let chId = chapterId;
          let sId = qSubjectId || activeIds.subjectId;

          if (!bsId || !sId) {
            try {
              const detRes = await fetchBatchInfo(batchId, 'details');
              const det = detRes?.data?.data || detRes?.data || detRes;
              const subjects = Array.isArray(det?.subjects) ? det.subjects : [];
              const target = normSlug(subjectId);
              const matched = subjects.find((s: any) =>
                [s?.slug, s?.subjectSlug, s?.subjectId?.slug, s?.subject?.slug].some(
                  (cand) => normSlug(cand) === target,
                ),
              );
              bsId = bsId || extractId(matched?.batchSubjectId) || extractId(matched);
              sId =
                sId ||
                extractId(matched?.subjectId) ||
                extractId(matched?.subject?._id) ||
                extractId(matched?.subjectDetails?._id);
            } catch {
              // ignore
            }
          }

          if (!chId) {
            const seen = new Set<string>();
            for (let p = 1; p <= 50; p += 1) {
              const subRes = await fetchSubjectInfo(batchId, subjectId, p);
              const list = extractList(subRes);
              if (list.length === 0) break;
              const matched = list.find(
                (c) =>
                  extractId(c) === topicId ||
                  normSlug(c?.slug) === normSlug(topicId),
              );
              chId = extractId(matched);
              if (chId) break;
              const sig = list
                .map((c) => extractId(c) || normSlug(c?.slug))
                .join('|');
              if (!sig || seen.has(sig)) break;
              seen.add(sig);
            }
          }

          if (!cancelled && (bsId || chId || sId)) {
            setResolvedIds({
              routeKey,
              batchSubjectId: bsId,
              chapterId: chId,
              subjectId: sId,
            });
          }

          const dppRes = await fetchDppList({
            batchId,
            subjectSlug: subjectId,
            topicSlug: topicId,
            batchSubjectId: bsId,
            chapterId: chId,
            page,
            limit: 20,
          });
          fetched = extractList(dppRes);
          const pag =
            dppRes?.paginate ||
            dppRes?.data?.paginate ||
            dppRes?.data?.pagination;
          const totalCount = Number(pag?.totalCount || pag?.total || 0);
          more = totalCount > 0 ? page * 20 < totalCount : fetched.length > 0;
        } else {
          const res = await fetchTopicInfo(
            batchId,
            subjectId,
            topicId,
            activeTab,
            page,
          );
          fetched = extractList(res);
          more = fetched.length > 0;
        }

        if (!cancelled) {
          setItems((prev) => (page === 1 ? fetched : [...prev, ...fetched]));
          setHasMore(more);
        }
      } catch (err: any) {
        if (!cancelled) {
          if (page === 1) setItems([]);
          setHasMore(false);
          const msg = err?.message || 'Failed to load content';
          setError(msg);
          toast.error(msg);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeTab, page, batchId, subjectId, topicId, qBatchSubjectId, qChapterId, qSubjectId]);

  // Fetch teacher avatars when viewing videos
  useEffect(() => {
    if (activeTab !== 'videos' || items.length === 0) return;
    const missingIds = Array.from(
      new Set(
        items.flatMap((it) =>
          (Array.isArray(it?.teachers)
            ? it.teachers
            : it?.teachers
              ? [it.teachers]
              : []
          ).map((t: any) => extractId(t)),
        ),
      ),
    ).filter((id) => id && teacherMap[id] === undefined);

    if (missingIds.length === 0) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchTeacherDetails(missingIds);
        const list = Array.isArray(res?.data) ? res.data : [];
        const next: Record<string, { name: string; imageUrl: string }> = {};
        missingIds.forEach((id) => {
          next[id] = { name: '', imageUrl: '' };
        });
        list.forEach((t: any) => {
          const id = extractId(t);
          if (id) {
            next[id] = {
              name: String(t?.name || ''),
              imageUrl: t?.imageId
                ? `${t.imageId.baseUrl || ''}${t.imageId.key || ''}`
                : String(t?.photoUrl || t?.PhotoUrl || ''),
            };
          }
        });
        if (!cancelled) setTeacherMap((prev) => ({ ...prev, ...next }));
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTab, items, teacherMap]);

  const handleTabChange = (tab: ContentTab) => {
    setLoading(true);
    setActiveTab(tab);
    setPage(1);
    setItems([]);
    setHasMore(true);
    setError('');
    setModalItem(null);
    setModalLoading(false);
    setModalError('');
  };

  const resolvePdf = async (att: any, pdfId: string): Promise<string> => {
    const direct = `${att?.baseUrl || ''}${att?.key || ''}`;
    try {
      const res = await fetchPdfUrl(
        batchId,
        subjectId,
        pdfId,
        String(att?._id || ''),
      );
      const data = res?.data?.data ?? res?.data;
      if (data?.baseUrl && data?.key) {
        return `${data.baseUrl}${data.key}`;
      }
      if (typeof data?.url === 'string' && data.url) {
        return data.url;
      }
      throw new Error('PDF is not available');
    } catch (err) {
      if (direct) return direct;
      throw err;
    }
  };

  const handleOpenPdf = async (
    att: any,
    pdfId: string,
    title?: string,
    isDppPdf = false,
  ) => {
    try {
      const url = await resolvePdf(att, pdfId);
      recordStudyHistory({
        type: isDppPdf ? 'dpp-pdf' : 'note',
        contentId: String(att?._id || att?.key || pdfId),
        title: title || att?.name || 'Document',
        batchId,
        subjectId,
        url,
        meta: { resolvedUrl: url, openedAt: new Date().toISOString() },
      });
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to open PDF');
    }
  };

  const handleDownloadPdf = async (att: any, pdfId: string) => {
    try {
      const url = await resolvePdf(att, pdfId);
      const a = document.createElement('a');
      a.href = url;
      a.download = att?.name || 'document.pdf';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      toast.error(err?.message || 'Unable to download PDF');
    }
  };

  const handleOpenAttachments = async (item: Record<string, any>) => {
    setModalItem(item);
    setModalLoading(true);
    setModalError('');

    const fetchOneSchedule = async (contentId: string) => {
      const res = await fetchScheduleDetails(batchId, subjectId, contentId);
      const data = res?.data?.data ?? res?.data;
      return Array.isArray(data)
        ? data.find((d) => String(d?._id || '') === contentId) || data[0]
        : data;
    };

    try {
      const sched = await fetchOneSchedule(String(item?._id || ''));
      if (!sched || typeof sched !== 'object') {
        throw new Error('No schedule details were returned');
      }
      const linkedCandidates = [
        ...toArr(sched?.dppScheduleId),
        ...toArr(sched?.dppScheduleIds),
        ...toArr(sched?.dppSchedules),
        ...toArr(sched?.scheduleIds),
        ...toArr(sched?.childSchedules),
      ];
      const linked: Array<Record<string, any>> = [];
      const linkedIds = new Set<string>();
      linkedCandidates.forEach((c: any) => {
        if (c && typeof c === 'object') {
          if (
            c.homeworkIds ||
            c.videoDetails ||
            c.exerciseIds ||
            c.urlType ||
            c.url
          ) {
            linked.push(c);
          } else if (c._id) {
            linkedIds.add(String(c._id));
          }
        } else if (c) {
          linkedIds.add(String(c));
        }
      });
      linkedIds.delete(String(item?._id || ''));
      const fetchedLinked = await Promise.all(
        Array.from(linkedIds)
          .slice(0, 12)
          .map(async (id) => {
            try {
              return await fetchOneSchedule(id);
            } catch {
              return null;
            }
          }),
      );
      fetchedLinked.forEach((f) => {
        if (f && typeof f === 'object') linked.push(f);
      });
      setModalItem({
        ...item,
        ...sched,
        _id: item?._id || sched?._id,
        __linkedSchedules: linked,
      });
    } catch (err: any) {
      const msg = err?.message || 'Unable to load attachments';
      setModalError(msg);
      toast.error(msg);
    } finally {
      setModalLoading(false);
    }
  };

  const handleWatchVideo = (item: Record<string, any>, isDppVideo = false) => {
    const childId = String(item?._id || '');
    const videoUrl = String(
      item?.videoDetails?.videoUrl ||
        item?.videoDetails?.embedCode ||
        item?.url ||
        '',
    );
    const params = new URLSearchParams({
      batchId,
      SubjectId: subjectId,
      ChildId: childId,
      Type: String(item?.urlType || ''),
      VideoUrl: videoUrl,
      isLocked: String(Boolean(item?.isLocked)),
      topicId: String(topicId || ''),
    });
    const route = `/watch?${params.toString()}`;
    recordStudyHistory({
      type: isDppVideo ? 'dpp-video' : 'lecture',
      contentId: childId || videoUrl,
      title: String(
        item?.topic || item?.videoDetails?.name || item?.name || 'Lecture',
      ),
      batchId,
      subjectId,
      meta: { route, schedule: item },
    });
    window.location.assign(route);
  };

  const handleAttemptDpp = (item: Record<string, any>) => {
    const details = item?.dppQuizDetails || {};
    const test = details?.test || {};
    const schedId = extractId(
      details?.batchScheduleId ||
        details?.scheduleId ||
        item?.batchScheduleId ||
        item?.scheduleId,
    );
    const subjId =
      extractId(
        details?.subjectId ||
          item?.subjectId ||
          item?.subject?.id ||
          item?.subject?._id,
      ) || resolvedSubjectId;
    const exId =
      extractId(details?.exerciseId || item?.exerciseId) || test?._id;

    if (!test?._id || !schedId || !subjId || !exId) {
      toast.error('This DPP is missing required start details.');
      return;
    }

    const params = new URLSearchParams({
      type: details?.tag || 'Start',
      source: 'BATCH_QUIZ',
      testSource: 'BATCH_QUIZ',
      scheduleId: schedId,
      batchScheduleId: schedId,
      batchId,
      chapterId,
      subjectId: subjId,
      exerciseId: exId,
    });
    const route = `/practice-v2/dpp/${encodeURIComponent(test._id)}?${params.toString()}`;
    recordStudyHistory({
      type: 'dpp-quiz',
      contentId: String(test._id),
      title: String(test.name || 'Lecture DPP'),
      batchId,
      subjectId: subjId,
      meta: { route, ...test },
    });
    router.push(route);
  };

  const switchChapter = (ch: Record<string, any>) => {
    if (!ch?.slug) return;
    const qs = new URLSearchParams();
    if (batchSubjectId) qs.set('batchSubjectId', batchSubjectId);
    if (resolvedSubjectId) qs.set('subjectId', resolvedSubjectId);
    if (ch?._id) qs.set('chapterId', String(ch._id));
    router.push(
      `/study/batches/${batchId}/subjects/${subjectId}/subject-topics/${ch.slug}${
        qs.toString() ? `?${qs.toString()}` : ''
      }`,
    );
  };

  const flattenedItems: Array<Record<string, any>> =
    activeTab === 'notes' || activeTab === 'DppNotes'
      ? items.flatMap((it, idx) => {
          const homeworks = [
            ...toArr(it?.homeworkIds),
            ...toArr(it?.dpp?.homeworkIds),
          ];
          const expanded = Array.from(
            new Map(
              homeworks
                .flatMap((hw: any) =>
                  toArr(hw?.attachmentIds).map((att: any, aIdx: number) => ({
                    ...it,
                    __noteHomework: hw,
                    __noteAttachment: att,
                    __noteKey: String(
                      att?._id ||
                        att?.key ||
                        `${it?._id || idx}-${hw?._id || 'note'}-${aIdx}`,
                    ),
                  })),
                )
                .map((x) => [x.__noteKey, x]),
            ).values(),
          );
          return expanded.length ? expanded : [it];
        })
      : items;

  return (
    <div className="mx-auto w-full max-w-6xl px-0 py-0 sm:px-4 sm:py-6">
      <div className="overflow-hidden bg-background sm:rounded-xl sm:border sm:shadow-sm lg:grid lg:h-[calc(100vh-8rem)] lg:min-h-[560px] lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="hidden overflow-y-auto border-r bg-background p-4 lg:block">
          <h2 className="mb-4 border-b pb-3 text-xs font-bold uppercase tracking-wide">
            All Chapters
          </h2>
          <div className="space-y-1.5">
            {chaptersLoading
              ? Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2.5 rounded-lg border border-transparent px-2.5 py-2"
                  >
                    <div className="skeleton-shimmer h-6 w-12 shrink-0 rounded" />
                    <div className="skeleton-shimmer h-3.5 flex-1 rounded" />
                  </div>
                ))
              : chapters.map((ch, idx) => {
                  const isCur =
                    String(ch?._id || '') === chapterId || ch?.slug === topicId;
                  return (
                    <button
                      key={String(ch?._id || ch?.slug || idx)}
                      type="button"
                      onClick={() => switchChapter(ch)}
                      className={`group flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition ${
                        isCur
                          ? 'border-[#7567ee]/40 bg-[#7567ee]/10 text-foreground'
                          : 'border-transparent text-muted-foreground hover:border-border hover:bg-muted/60 hover:text-foreground'
                      }`}
                    >
                      <span
                        className={`shrink-0 rounded px-1.5 py-1 text-[9px] font-bold tracking-wide ${
                          isCur
                            ? 'bg-background text-[#7567ee] shadow-sm'
                            : 'bg-muted group-hover:bg-background'
                        }`}
                      >
                        CH - {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="line-clamp-2 min-w-0 flex-1 text-xs font-medium leading-5">
                        {ch?.name || formatChapterName(ch?.slug || '')}
                      </span>
                    </button>
                  );
                })}
          </div>
        </aside>

        <section className="min-w-0 overflow-y-auto p-2 sm:p-5">
          <div className="bg-background pt-2 sm:pt-0">
            <div className="no-scrollbar overflow-x-auto border-b">
              <div className="flex min-w-max justify-center gap-5 sm:w-full sm:min-w-0 sm:gap-7">
                {TABS.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => handleTabChange(t.value)}
                    className={`relative pb-3 text-[13px] font-medium transition-colors sm:text-sm ${
                      activeTab === t.value
                        ? 'text-[#7567ee]'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {t.label}
                    {activeTab === t.value && (
                      <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-[#7567ee]" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4">
            {loading
              ? Array.from({ length: 6 }).map((_, i) => (
                  <TopicCardSkeleton
                    key={i}
                    kind={
                      activeTab === 'dpps' || activeTab === 'DppVideos'
                        ? 'dpp'
                        : activeTab === 'videos'
                          ? 'lecture'
                          : 'note'
                    }
                  />
                ))
              : flattenedItems.map((it, idx) => {
                  if (activeTab === 'dpps') {
                    const details = it?.dppQuizDetails;
                    const test = details?.test || {};
                    const dStr = test?.createdAt
                      ? new Date(test.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })
                      : '';
                    return (
                      <article
                        key={String(test?._id || idx)}
                        className="rounded-2xl border bg-background p-4 shadow-sm transition hover:shadow-md"
                      >
                        <div className="flex gap-3">
                          <img
                            src="https://static.pw.live/pw-omni/assets/svg/dpp-v2-chin-icon-1762937440.svg"
                            alt="DPP"
                            className="h-20 w-20 shrink-0 rounded-xl object-contain"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="mb-1 text-xs text-muted-foreground">
                              DPP {dStr ? `• ${dStr}` : ''}
                            </div>
                            <h3
                              className="truncate text-sm font-semibold"
                              title={test?.name}
                            >
                              {test?.name || 'Untitled DPP'}
                            </h3>
                            <p className="mt-2 text-xs text-muted-foreground">
                              {test?.totalQuestions || 0} Qs •{' '}
                              {test?.totalMarks || 0} Marks
                              {test?.maxDuration
                                ? ` • ${test.maxDuration} min`
                                : ''}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAttemptDpp(it)}
                          className="mt-4 flex w-full items-center justify-center gap-2 rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white"
                        >
                          <NotebookPen className="h-4 w-4" />
                          Attempt
                        </button>
                      </article>
                    );
                  }

                  if (activeTab === 'DppVideos') {
                    const dStr = it?.date
                      ? new Date(it.date).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })
                      : '';
                    const vTitle =
                      it?.topic || it?.videoDetails?.name || 'DPP Solution Video';
                    return (
                      <article
                        key={String(it?._id || idx)}
                        className="rounded-2xl border bg-background p-3 shadow-sm transition hover:shadow-md"
                      >
                        <div className="flex items-center gap-3">
                          <img
                            src="https://static.pw.live/study-mf/assets/svg/dpp-android-1764087274.svg"
                            alt="DPP Video"
                            className="h-[72px] w-[72px] shrink-0 rounded-xl bg-amber-100 object-contain"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                              <span>DPP Video</span>
                              {dStr && <span>• {dStr}</span>}
                            </div>
                            <h3
                              className="truncate text-sm font-semibold sm:text-base"
                              title={vTitle}
                            >
                              {vTitle}
                            </h3>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleWatchVideo(it, true)}
                          className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white"
                        >
                          <PlayCircle className="h-5 w-5" />
                          Watch DPP Solution Video
                        </button>
                      </article>
                    );
                  }

                  if (
                    activeTab === 'notes' ||
                    activeTab === 'DppNotes' ||
                    (!it?.videoDetails && !it?.urlType)
                  ) {
                    const hw = it?.__noteHomework || it?.homeworkIds?.[0] || {};
                    const att = it?.__noteAttachment || hw?.attachmentIds?.[0];
                    const isDppPdf = activeTab === 'DppNotes';
                    const title =
                      hw?.name ||
                      hw?.topic ||
                      it?.topic ||
                      (isDppPdf ? 'Untitled DPP PDF' : 'Untitled Note');
                    const rawDate = it?.date || hw?.createdAt || att?.createdAt;
                    const dateStr = rawDate
                      ? new Date(rawDate).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })
                      : '';
                    return (
                      <article
                        key={String(it?.__noteKey || it?._id || idx)}
                        className="rounded-2xl border bg-background p-3 shadow-sm transition hover:shadow-md"
                      >
                        <div className="flex items-center gap-3">
                          <img
                            src={
                              isDppPdf
                                ? 'https://static.pw.live/study-mf/assets/svg/dpp-android-1764087274.svg'
                                : 'https://static.pw.live/study-mf/assets/svg/notes-android-1764087133.svg'
                            }
                            alt={isDppPdf ? 'DPP PDF' : 'Notes'}
                            className={`h-[72px] w-[72px] shrink-0 rounded-xl object-contain ${
                              isDppPdf ? 'bg-amber-100' : 'bg-sky-100'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex items-center gap-2 text-xs uppercase text-muted-foreground">
                              <span>{isDppPdf ? 'DPP PDF' : 'Notes'}</span>
                              {dateStr && <span>• {dateStr}</span>}
                            </div>
                            <h3
                              className="truncate text-sm font-semibold sm:text-base"
                              title={title}
                            >
                              {title}
                            </h3>
                          </div>
                        </div>

                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenPdf(
                                att,
                                String(it?._id || ''),
                                title,
                                isDppPdf,
                              )
                            }
                            className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white"
                          >
                            <Eye className="h-5 w-5" />
                            {isDppPdf ? 'View DPP PDF' : 'View Note'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadPdf(att, String(it?._id || ''))
                            }
                            className="flex w-12 shrink-0 items-center justify-center rounded-md bg-muted transition hover:bg-[#7567ee] hover:text-white"
                            aria-label={
                              isDppPdf ? 'Download DPP PDF' : 'Download note'
                            }
                          >
                            <Download className="h-5 w-5" />
                          </button>
                        </div>
                      </article>
                    );
                  }

                  // Video Lecture Card
                  const rawT = Array.isArray(it?.teachers)
                    ? it.teachers[0]
                    : it?.teachers;
                  const tInfo = teacherMap[extractId(rawT)];
                  const rawTImg =
                    rawT && typeof rawT === 'object' && rawT?.imageId
                      ? `${rawT.imageId.baseUrl || ''}${rawT.imageId.key || ''}`
                      : '';
                  const teacherImg =
                    tInfo?.imageUrl ||
                    rawTImg ||
                    it?.videoDetails?.image ||
                    '/assets/img/teacher-placeholder.png';
                  const teacherName =
                    tInfo?.name ||
                    (rawT && typeof rawT === 'object' ? rawT?.name : '') ||
                    'Teacher';
                  const lecTitle =
                    it?.topic ||
                    it?.videoDetails?.name ||
                    'Lecture On Above Topic';
                  const lecDate = it?.date
                    ? new Date(it.date).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })
                    : '';
                  const attachedDpp = extractAttachedDppQuiz(it);
                  const dppTest = attachedDpp?.dppQuizDetails?.test;

                  return (
                    <article
                      key={String(it?._id || idx)}
                      className="overflow-hidden rounded-2xl border border-t-[6px] border-t-muted bg-background shadow-sm transition hover:shadow-md"
                    >
                      <div className="p-4">
                        <div className="flex items-start gap-3">
                          <div className="relative h-[72px] w-[72px] shrink-0 lg:h-[58px] lg:w-[58px]">
                            <div className="h-full w-full overflow-hidden rounded-lg bg-pink-100">
                              <img
                                src={teacherImg}
                                alt={teacherName}
                                className="h-full w-full object-contain object-bottom"
                                onError={(e) => {
                                  e.currentTarget.src =
                                    '/assets/img/teacher-placeholder.png';
                                }}
                              />
                            </div>
                            <PlayCircle className="absolute -right-1 -bottom-1 z-10 h-7 w-7 text-red-500 drop-shadow-sm" />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                              <span>Lecture</span>
                              {lecDate && <span>• {lecDate}</span>}
                            </div>
                            <h3 className="line-clamp-1 text-sm font-semibold sm:line-clamp-2 sm:text-base">
                              {lecTitle}
                            </h3>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {formatDuration(it?.videoDetails?.duration)}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2 sm:max-w-md sm:pl-[70px]">
                          <button
                            type="button"
                            onClick={() => handleWatchVideo(it, false)}
                            className="flex items-center justify-center gap-2 rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white"
                          >
                            <PlayCircle className="h-5 w-5" />
                            Watch
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenAttachments(it)}
                            className="rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-muted/70"
                          >
                            Notes & more
                          </button>
                        </div>
                      </div>

                      {attachedDpp && dppTest?._id && (
                        <button
                          type="button"
                          onClick={() => handleAttemptDpp(attachedDpp)}
                          className="flex w-full items-center justify-between gap-3 border-t px-4 py-3 text-left text-xs transition hover:bg-muted/50"
                        >
                          <span className="flex min-w-0 items-center gap-2 font-medium text-amber-700 dark:text-amber-400">
                            <NotebookPen className="h-4 w-4 shrink-0" />
                            <span className="truncate">
                              {dppTest?.name || 'Lecture DPP'}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1 font-medium">
                            Attempt DPP
                            <ChevronRight className="h-4 w-4" />
                          </span>
                        </button>
                      )}
                    </article>
                  );
                })}
          </div>

          {!loading && error && (
            <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-center text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              {error}
            </div>
          )}

          {!loading && !error && items.length === 0 && (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No {TABS.find((t) => t.value === activeTab)?.label || 'content'}{' '}
              available in this chapter.
            </div>
          )}

          {hasMore && !loading && items.length > 0 && (
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  if (!loadingMore && hasMore) setPage((p) => p + 1);
                }}
                disabled={loadingMore}
                className="rounded-md border px-5 py-2 text-sm font-medium transition hover:bg-muted disabled:opacity-50"
              >
                {loadingMore ? 'Loading...' : 'Load More'}
              </button>
            </div>
          )}
        </section>
      </div>

      <AttachmentsModal
        open={Boolean(modalItem)}
        title={
          modalItem?.topic || modalItem?.videoDetails?.name || 'Attachments'
        }
        loading={modalLoading}
        error={modalError}
        notes={modalItem ? extractNotesList(modalItem) : []}
        dppQuiz={modalItem ? extractAttachedDppQuiz(modalItem) : null}
        dppPdfs={modalItem ? extractDppPdfsList(modalItem) : []}
        dppVideos={modalItem ? extractDppVideosList(modalItem) : []}
        onClose={() => setModalItem(null)}
        onOpenPdf={(att, id) =>
          handleOpenPdf(att, String(modalItem?._id || id), att?.name, false)
        }
        onAttemptDpp={handleAttemptDpp}
        onWatchDppVideo={(vid) => handleWatchVideo(vid, true)}
      />
    </div>
  );
}
