export interface NormalizedNote {
  id: string;
  title: string;
  label: string;
  subject: string;
  date: string;
  url: string;
  fileName: string;
  batchId: string;
  subjectId: string;
  pdfId: string;
  attachmentId: string;
}

const toArr = <T,>(v: T | T[] | null | undefined): T[] =>
  Array.isArray(v) ? v : v ? [v] : [];

export function isVideoSchedule(item: Record<string, any> | null | undefined): boolean {
  if (!item) return false;
  const lectureType = String(item.lectureType || '').toUpperCase();
  const urlType = String(item.urlType || item.scheduleType || '').toLowerCase();
  const start = new Date(item.startTime || item.date || 0).getTime();
  const end = new Date(item.endTime || item.startTime || 0).getTime();
  const validRange = Number.isFinite(start) && Number.isFinite(end) && end > start;
  return (
    item.isVideoLecture === true ||
    (lectureType === 'LIVE' && validRange) ||
    ['awsvideo', 'penpencilvdo', 'youtube'].includes(urlType) ||
    Boolean(
      item.videoDetails ||
        item.url ||
        item.meetingId ||
        item.publicUrl ||
        item.ytStreamUrl,
    )
  );
}

export function getScheduleStatus(item: Record<string, any> | null | undefined) {
  const status = String(item?.status || '').toUpperCase();
  const tag = String(item?.tag || '').toUpperCase();
  const start = new Date(item?.startTime || 0).getTime();
  const end = new Date(item?.endTime || 0).getTime();
  const now = Date.now();

  const isCancelled = status === 'CANCELED' || status === 'CANCELLED';
  const activeFlag =
    ['LIVE', 'STARTED', 'ONGOING', 'IN_PROGRESS'].includes(status) ||
    tag === 'LIVE' ||
    Boolean(item?.currentlyActive);
  const inWindow =
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start <= now &&
    now <= end &&
    status !== 'COMPLETED';
  const isLive = !isCancelled && status !== 'COMPLETED' && (activeFlag || inWindow);
  const isUpcoming = !isCancelled && !isLive && Number.isFinite(start) && start > now;
  const isEnded = !isCancelled && !isLive && !isUpcoming;

  return { isCancelled, isLive, isUpcoming, isEnded };
}

export function extractNotesFromSchedules(
  schedules: Array<Record<string, any>>,
): NormalizedNote[] {
  const map = new Map<string, NormalizedNote>();

  toArr(schedules).forEach((sched) => {
    const homeworks = [
      ...toArr(sched?.homeworkIds),
      ...toArr(sched?.dpp?.homeworkIds),
    ];

    homeworks.forEach((hw: Record<string, any>) => {
      toArr(hw?.attachmentIds).forEach((att: Record<string, any>) => {
        const baseUrl = String(att?.baseUrl || '');
        const key = String(att?.key || '');
        const url = baseUrl && key ? `${baseUrl}${key}` : '';
        const batchId = String(sched?.batchId || '');
        const subj = sched?.subject || sched?.subjectId;
        const subjectId = String(
          sched?.subject?.slug ||
            sched?.subjectId?.slug ||
            (typeof subj === 'string' ? subj : subj?._id || ''),
        );
        const pdfId = String(sched?._id || '');
        const attachmentId = String(att?._id || '');

        if (!url && (!batchId || !subjectId || !pdfId)) return;

        const noteLabel = String(hw?.note || '');
        const title = String(
          hw?.topic || hw?.name || att?.name || sched?.topic || 'Class Notes',
        );
        const isDpp = /dpp|test paper|practice test/i.test(`${noteLabel} ${title}`);
        const rawDate =
          sched?.date || sched?.startTime || hw?.createdAt || att?.createdAt;
        const date = rawDate
          ? new Date(rawDate).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
            })
          : '';

        const item: NormalizedNote = {
          id: String(
            att?._id ||
              att?.key ||
              `${sched?._id || 'schedule'}-${hw?._id || title}`,
          ),
          title,
          label: noteLabel || (isDpp ? 'Test Paper' : 'Notes'),
          subject: String(
            sched?.subject?.name || sched?.subjectId?.name || '',
          ),
          date,
          url,
          fileName: String(att?.name || `${title}.pdf`),
          batchId,
          subjectId,
          pdfId,
          attachmentId,
        };
        map.set(item.id || item.url, item);
      });
    });
  });

  return Array.from(map.values());
}

export function formatCountdown(startTime: string | number | Date): string {
  const diff = new Date(startTime).getTime() - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return 'shortly';
  const totalMins = Math.max(1, Math.ceil(diff / 60000));
  const days = Math.floor(totalMins / 1440);
  const hours = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (mins && parts.length < 2) parts.push(`${mins}m`);
  return parts.join(' ') || 'shortly';
}
