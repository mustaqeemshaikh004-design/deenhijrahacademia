import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Inbox,
  Loader2,
  Play,
  Trash2,
  Unlock,
  Lock,
  Video,
} from 'lucide-react';
import type { CompletedVideoArchive, Course } from '../types';
import { ProtectedVideoPlayer } from './ProtectedVideoPlayer';

interface PendingRecordingsBoxProps {
  courses: Course[];
  onUpdateRecording?: (
    courseId: string,
    recId: string,
    patch: Partial<CompletedVideoArchive>
  ) => Promise<void>;
  onDeleteRecording?: (courseId: string, recId: string) => Promise<void>;
  viewerEmail?: string;
  customLogoUrl?: string;
  title?: string;
}

interface PendingDraft {
  title: string;
  duration: string;
  isOrientation: boolean;
}

export const PendingRecordingsBox: React.FC<PendingRecordingsBoxProps> = ({
  courses,
  onUpdateRecording,
  onDeleteRecording,
  viewerEmail,
  customLogoUrl,
  title = 'Pending Recordings Box (Review Before Publishing)',
}) => {
  const [drafts, setDrafts] = useState<Record<string, PendingDraft>>({});
  const [previewRecId, setPreviewRecId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const pendingItems: Array<{ course: Course; recording: CompletedVideoArchive }> = [];
  for (const course of courses) {
    for (const recording of course.videoArchives || []) {
      if (recording.approvalStatus === 'pending') {
        pendingItems.push({ course, recording });
      }
    }
  }

  const getDraft = (rec: CompletedVideoArchive): PendingDraft =>
    drafts[rec.id] || {
      title: rec.title,
      duration: rec.duration || '45 min',
      isOrientation: Boolean(rec.isOrientation),
    };

  const setDraftField = (
    rec: CompletedVideoArchive,
    patch: Partial<PendingDraft>
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [rec.id]: {
        ...getDraft(rec),
        ...patch,
      },
    }));
  };

  const handleApprove = async (course: Course, rec: CompletedVideoArchive) => {
    if (!onUpdateRecording) return;
    const draft = getDraft(rec);
    setBusyKey(`approve:${rec.id}`);
    setActionError(null);
    try {
      await onUpdateRecording(course.id, rec.id, {
        title: draft.title.trim() || rec.title,
        duration: draft.duration.trim() || rec.duration,
        isOrientation: draft.isOrientation,
        approvalStatus: 'approved',
      });
      if (previewRecId === rec.id) {
        setPreviewRecId(null);
      }
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to approve recording.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDiscard = async (course: Course, rec: CompletedVideoArchive) => {
    if (!onDeleteRecording) return;
    setBusyKey(`delete:${rec.id}`);
    setActionError(null);
    try {
      await onDeleteRecording(course.id, rec.id);
      if (previewRecId === rec.id) {
        setPreviewRecId(null);
      }
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to discard pending recording.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0B192C] border border-amber-300/80 dark:border-amber-500/40 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-400/30 flex items-center justify-center shrink-0">
            <Inbox className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Recordings from Live Sanctuary sessions or staff uploads arrive here first. Review, rename, and approve to publish to enrolled students.
            </p>
          </div>
        </div>

        <div className="text-xs font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-300 whitespace-nowrap">
          {pendingItems.length} awaiting review
        </div>
      </div>

      {actionError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-500/40 text-xs text-rose-700 dark:text-rose-200">
          {actionError}
        </div>
      )}

      {pendingItems.length === 0 ? (
        <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
          No pending live sanctuary recordings awaiting review.
        </div>
      ) : (
        <div className="space-y-4">
          {pendingItems.map(({ course, recording }) => {
            const draft = getDraft(recording);
            const isApproving = busyKey === `approve:${recording.id}`;
            const isDiscarding = busyKey === `delete:${recording.id}`;
            const isPreviewOpen = previewRecId === recording.id;
            const sourceLabel =
              recording.uploadedByRole === 'live_session'
                ? 'Live Sanctuary'
                : 'Staff Upload';

            return (
              <div
                key={recording.id}
                className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-[#071120] border border-slate-200 dark:border-slate-800 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#0284C7] dark:text-[#00F2FE]">
                      {course.code} · {course.title}
                    </span>
                    <span aria-hidden="true">/</span>
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-semibold">
                      <Video className="w-3 h-3" />
                      {sourceLabel}
                    </span>
                    {recording.meetingId && (
                      <>
                        <span aria-hidden="true">/</span>
                        <span className="tabular-nums">Meeting {recording.meetingId}</span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <Clock className="w-3 h-3" />
                    <span>{new Date(recording.recordedAt).toLocaleString()}</span>
                    <span aria-hidden="true">·</span>
                    <span>{recording.fileSize || 'MP4/WebM'}</span>
                  </div>
                </div>

                {recording.sourceMeetingTitle &&
                  recording.sourceMeetingTitle !== draft.title && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Captured session: {recording.sourceMeetingTitle}
                    </div>
                  )}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-6">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Published Lecture Title
                    </label>
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) =>
                        setDraftField(recording, { title: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Duration
                    </label>
                    <input
                      type="text"
                      value={draft.duration}
                      onChange={(e) =>
                        setDraftField(recording, { duration: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-4 flex items-center justify-between md:justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDraftField(recording, {
                          isOrientation: !draft.isOrientation,
                        })
                      }
                      className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      {draft.isOrientation ? (
                        <Unlock className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-amber-500" />
                      )}
                      <span>
                        {draft.isOrientation ? 'Public Orientation' : 'Enrolled Only'}
                      </span>
                    </button>
                  </div>
                </div>

                {isPreviewOpen && (
                  <div className="max-w-2xl pt-1">
                    <ProtectedVideoPlayer
                      courseId={course.id}
                      recording={recording}
                      isEnrolled={true}
                      isAdmin={true}
                      isStaff={true}
                      viewerEmail={viewerEmail}
                      customLogoUrl={customLogoUrl}
                      fallbackThumbnail={course.thumbnail}
                      onEnroll={() => {}}
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewRecId((prev) =>
                        prev === recording.id ? null : recording.id
                      )
                    }
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#0284C7] dark:text-[#00F2FE] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{isPreviewOpen ? 'Hide Preview' : 'Preview Recording'}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    {onDeleteRecording && (
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => void handleDiscard(course, recording)}
                        className="px-3 py-1.5 rounded-xl border border-rose-300 dark:border-rose-500/40 text-xs font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                      >
                        {isDiscarding ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        <span>Discard</span>
                      </button>
                    )}

                    {onUpdateRecording && (
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => void handleApprove(course, recording)}
                        className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#00F2FE] to-[#10B981] text-slate-950 text-xs font-bold hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                      >
                        {isApproving ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>Approve &amp; Publish</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
