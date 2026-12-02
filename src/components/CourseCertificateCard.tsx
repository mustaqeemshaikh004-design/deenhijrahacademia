import React, { useEffect, useRef, useState } from 'react';
import { Award, CheckCircle2, Eye, EyeOff, FileDown, Loader2, Lock } from 'lucide-react';
import type { Course, StudentSubmission, User } from '../types';
import {
  buildCertificateCredentialId,
  generateCourseCertificatePdf,
  renderCourseCertificateCanvas,
  resolveCertificateStudentName,
} from '../utils/courseCertificatePdf';
import type { CourseModuleCompletionStatus } from '../utils/moduleQuizHelper';

interface CourseCertificateCardProps {
  student: Pick<User, 'id' | 'firstName' | 'lastName' | 'email'>;
  course: Course;
  progress: CourseModuleCompletionStatus;
  submissions?: StudentSubmission[];
  compact?: boolean;
}

export const CourseCertificateCard: React.FC<CourseCertificateCardProps> = ({
  student,
  course,
  progress,
  submissions = [],
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showPreview, setShowPreview] = useState(!compact);
  const [downloading, setDownloading] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const studentName = resolveCertificateStudentName(student);
  const certificateId = buildCertificateCredentialId(student.id, course);

  useEffect(() => {
    if (!progress.allModulesCompleted || !showPreview || !canvasRef.current) return;
    let cancelled = false;

    const draw = () => {
      if (cancelled || !canvasRef.current) return;
      try {
        renderCourseCertificateCanvas(canvasRef.current, {
          student,
          course,
          completedModulesCount: progress.completedCount,
          totalModulesCount: progress.totalCount,
          submissions,
        });
      } catch {
        // Ignore transient canvas sizing issues
      }
    };

    draw();
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(draw).catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [
    progress.allModulesCompleted,
    progress.completedCount,
    progress.totalCount,
    showPreview,
    student.id,
    student.firstName,
    student.lastName,
    student.email,
    course.id,
    course.title,
    course.code,
    course.level,
    course.instructorName,
    submissions,
  ]);

  const handleDownloadCertificate = async () => {
    if (!progress.allModulesCompleted || downloading) return;
    setDownloading(true);
    setDownloadError(null);
    setDownloadStatus(null);
    try {
      const result = await generateCourseCertificatePdf({
        student,
        course,
        completedModulesCount: progress.completedCount,
        totalModulesCount: progress.totalCount,
        submissions,
      });
      setDownloadStatus(`PDF certificate downloaded: ${result.fileName}`);
      window.setTimeout(() => {
        setDownloadStatus((prev) =>
          prev === `PDF certificate downloaded: ${result.fileName}` ? null : prev
        );
      }, 6000);
    } catch (err: unknown) {
      setDownloadError(
        err instanceof Error ? err.message : 'Unable to generate PDF certificate.'
      );
    } finally {
      setDownloading(false);
    }
  };

  if (progress.totalCount === 0) {
    return (
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Award className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
          <div>
            <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
              Course Completion Certificate
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Certificates become available once curriculum modules are published for {course.title}.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!progress.allModulesCompleted) {
    return (
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                Course Completion Certificate Locked
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Complete all {progress.totalCount} curriculum modules in{' '}
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {course.title}
                </span>{' '}
                to unlock and download your verified PDF certificate.
              </p>
            </div>
          </div>

          <div className="text-xs font-mono font-bold text-[#0284C7] dark:text-[#00F2FE] tabular-nums shrink-0">
            {progress.completedCount} / {progress.totalCount} Modules ({progress.percent}%)
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#0284C7] to-[#10B981] transition-all duration-300"
            style={{ width: `${Math.max(4, progress.percent)}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-700/60 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-600/15 dark:bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>All {progress.totalCount} Modules Completed</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>Credential {certificateId}</span>
            </div>

            <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug">
              Course Completion Certificate Ready
            </h4>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              Recipient:{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {studentName}
              </span>{' '}
              · Course:{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {course.title}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {showPreview ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>Hide Preview</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Certificate</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadCertificate()}
            className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all shadow-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {downloading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            <span>{downloading ? 'Generating PDF...' : 'Download PDF Certificate'}</span>
          </button>
        </div>
      </div>

      {(downloadStatus || downloadError) && (
        <div
          className={`px-3.5 py-2.5 rounded-xl text-xs border flex items-center justify-between gap-2 ${
            downloadError
              ? 'bg-rose-50 dark:bg-rose-950/70 border-rose-200 dark:border-rose-700/60 text-rose-700 dark:text-rose-300'
              : 'bg-white dark:bg-slate-900/90 border-emerald-200 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <span>{downloadError || downloadStatus}</span>
          <button
            type="button"
            onClick={() => {
              setDownloadError(null);
              setDownloadStatus(null);
            }}
            className="text-[11px] font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {showPreview && (
        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-[#FCFBF7] shadow-md">
          <canvas
            ref={canvasRef}
            width={2100}
            height={1485}
            aria-label={`Certificate of Completion for ${studentName} in ${course.title}`}
            className="w-full h-auto block aspect-[297/210]"
          />
        </div>
      )}
    </div>
  );
};
