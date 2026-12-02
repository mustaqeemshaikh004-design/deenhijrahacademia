import React, { useState, useMemo, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Library,
  Play,
  BookOpen,
  ListVideo,
  Video,
  Plus,
  Search,
  Upload,
  Loader2,
  Trash2,
  ExternalLink,
  RotateCcw,
  ArrowLeft,
  CheckCircle2,
  Maximize2,
  Sparkles,
  FileText,
  Link2,
} from 'lucide-react';
import type { Course, LibraryResource, LibraryResourceKind, User } from '../types';
import { resolveMediaSrc } from '../assets/fallbacks';
import { convertMediaUrlToEmbed } from '../utils/mediaUrlHelper';
import {
  uploadAssetSmart,
  uploadMp4VideoSmart,
  uploadPdfDocumentSmart,
} from '../services/firebaseService';

export interface CreateLibraryResourcePayload {
  id?: string;
  title: string;
  description: string;
  resourceKind: LibraryResourceKind;
  mediaUrl: string;
  storagePath?: string;
  thumbnailUrl: string;
  authorOrSpeaker: string;
  category: string;
  durationOrPages: string;
  courseId?: string;
}

interface LibrarySectionProps {
  resources: LibraryResource[];
  courses: Course[];
  currentUser: User | null;
  onCreateResource: (payload: CreateLibraryResourcePayload) => Promise<LibraryResource>;
  onDeleteResource: (id: string, storagePath?: string) => Promise<void>;
  onNavigateAuth?: (mode: 'signin' | 'signup') => void;
}

type ViewMode = 'browse' | 'add' | 'watch' | 'read';

const LIBRARY_CATEGORIES = [
  'Islamic Scholarship',
  'Seerah & History',
  'Quran & Tafsir',
  'Arabic & Nahw',
  'Aqeedah & Creed',
  'Fiqh & Usul',
  'Spirituality & Ethics',
];

export const LibrarySection: React.FC<LibrarySectionProps> = ({
  resources,
  courses,
  currentUser,
  onCreateResource,
  onDeleteResource,
}) => {
  const isStaff = currentUser?.role === 'admin' || currentUser?.role === 'teacher';

  const [viewMode, setViewMode] = useState<ViewMode>('browse');
  const [selectedResource, setSelectedResource] = useState<LibraryResource | null>(null);

  // Browse filters
  const [kindFilter, setKindFilter] = useState<'all' | LibraryResourceKind>('all');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Book Reader Zoom Height
  const [readerSize, setReaderSize] = useState<'compact' | 'standard' | 'expanded'>('standard');

  // Full-Page Add Resource Form State
  const [pendingResourceId, setPendingResourceId] = useState(() => `lib-${Date.now()}`);
  const [resourceKind, setResourceKind] = useState<LibraryResourceKind>('playlist');
  const [title, setTitle] = useState('');
  const [authorOrSpeaker, setAuthorOrSpeaker] = useState(
    currentUser ? `${currentUser.firstName} ${currentUser.lastName}`.trim() : 'Mustaqeem Shaikh'
  );
  const [category, setCategory] = useState('Islamic Scholarship');
  const [durationOrPages, setDurationOrPages] = useState('');
  const [courseId, setCourseId] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [storagePath, setStoragePath] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('fallback://course');
  const [description, setDescription] = useState('');
  const [videoUploadPct, setVideoUploadPct] = useState<number | null>(null);
  const [pdfUploadPct, setPdfUploadPct] = useState<number | null>(null);
  const [thumbUploadPct, setThumbUploadPct] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [viewMode, selectedResource?.id]);

  // Keep selectedResource synchronized with incoming list updates
  const activeResource = useMemo(() => {
    if (!selectedResource) return null;
    return resources.find((r) => r.id === selectedResource.id) || selectedResource;
  }, [resources, selectedResource]);

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resources.filter((item) => {
      if (kindFilter !== 'all' && item.resourceKind !== kindFilter) return false;
      if (courseFilter !== 'all' && (item.courseId || '') !== courseFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.authorOrSpeaker.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [resources, kindFilter, courseFilter, searchQuery]);

  const counts = useMemo(
    () => ({
      all: resources.length,
      playlist: resources.filter((r) => r.resourceKind === 'playlist').length,
      recording: resources.filter((r) => r.resourceKind === 'recording').length,
      book: resources.filter((r) => r.resourceKind === 'book').length,
    }),
    [resources]
  );

  const liveEmbedPreview = useMemo(() => {
    if (!mediaUrl.trim()) return null;
    return convertMediaUrlToEmbed(mediaUrl, resourceKind);
  }, [mediaUrl, resourceKind]);

  const resetAddForm = () => {
    setPendingResourceId(`lib-${Date.now()}`);
    setTitle('');
    setAuthorOrSpeaker(
      currentUser ? `${currentUser.firstName} ${currentUser.lastName}`.trim() : 'Mustaqeem Shaikh'
    );
    setCategory('Islamic Scholarship');
    setDurationOrPages('');
    setCourseId('');
    setMediaUrl('');
    setStoragePath('');
    setThumbnailUrl('fallback://course');
    setDescription('');
    setFormError(null);
  };

  const handleOpenResource = (item: LibraryResource) => {
    setSelectedResource(item);
    setPendingDeleteId(null);
    setViewMode(item.resourceKind === 'book' ? 'read' : 'watch');
  };

  const handleConfirmDelete = async (item: LibraryResource) => {
    setDeletingId(item.id);
    try {
      await onDeleteResource(item.id, item.storagePath);
      setPendingDeleteId(null);
      if (activeResource?.id === item.id) {
        setSelectedResource(null);
        setViewMode('browse');
      }
    } catch {
      // App toast handles failure feedback
    } finally {
      setDeletingId(null);
    }
  };

  const handleMp4Upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setVideoUploadPct(2);
    try {
      const res = await uploadMp4VideoSmart(
        'library_recording',
        file,
        { recordingId: pendingResourceId },
        (pct) => setVideoUploadPct(pct)
      );
      setMediaUrl(res.streamUrl);
      setStoragePath(res.storagePath || '');
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
      }
      if (!durationOrPages.trim() && res.fileSize) {
        setDurationOrPages(`MP4 · ${res.fileSize}`);
      }
      setVideoUploadPct(null);
    } catch (err: unknown) {
      setVideoUploadPct(null);
      setFormError(err instanceof Error ? err.message : 'Unable to upload .mp4 recording.');
    } finally {
      e.target.value = '';
    }
  };

  const handleBookPdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setPdfUploadPct(10);
    try {
      const res = await uploadPdfDocumentSmart('library_book', file, (pct) =>
        setPdfUploadPct(pct)
      );
      setMediaUrl(res.url);
      setStoragePath(res.storagePath || '');
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
      }
      if (!durationOrPages.trim()) {
        const mb = (res.sizeBytes / (1024 * 1024)).toFixed(1);
        setDurationOrPages(`PDF · ${mb} MB`);
      }
      setPdfUploadPct(null);
    } catch (err: unknown) {
      setPdfUploadPct(null);
      setFormError(err instanceof Error ? err.message : 'Unable to upload .pdf book.');
    } finally {
      e.target.value = '';
    }
  };

  const handleThumbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setThumbUploadPct(10);
    try {
      const res = await uploadAssetSmart(
        'library_thumbnail',
        file,
        (pct) => setThumbUploadPct(pct),
        { recordingId: pendingResourceId }
      );
      setThumbnailUrl(res.url);
      setThumbUploadPct(null);
    } catch (err: unknown) {
      setThumbUploadPct(null);
      setFormError(err instanceof Error ? err.message : 'Unable to upload thumbnail.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmitResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Please provide a title for this library resource.');
      return;
    }
    if (!mediaUrl.trim()) {
      setFormError(
        resourceKind === 'book'
          ? 'Please upload a .pdf book or paste a digital book link.'
          : resourceKind === 'recording'
          ? 'Please upload an .mp4 video or paste an MP4 stream URL.'
          : 'Please paste a playlist or video link (YouTube, Vimeo, Drive, Archive, or MP4).'
      );
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      const created = await onCreateResource({
        id: pendingResourceId,
        title: title.trim(),
        description: description.trim(),
        resourceKind,
        mediaUrl: mediaUrl.trim(),
        storagePath: storagePath || undefined,
        thumbnailUrl: thumbnailUrl.trim() || 'fallback://course',
        authorOrSpeaker: authorOrSpeaker.trim() || 'Deen Hijrah Faculty',
        category: category.trim() || 'Islamic Scholarship',
        durationOrPages: durationOrPages.trim(),
        courseId: courseId || undefined,
      });
      resetAddForm();
      setSelectedResource(created);
      setViewMode(created.resourceKind === 'book' ? 'read' : 'watch');
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to publish library resource.');
    } finally {
      setSubmitting(false);
    }
  };

  const getCourseTitle = (cid?: string) =>
    cid ? courses.find((c) => c.id === cid)?.title || '' : '';

  // ==================== FULL-PAGE ADD RESOURCE STUDIO ====================
  if (viewMode === 'add' && isStaff) {
    return (
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="py-8 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-6 text-slate-900 dark:text-slate-100"
      >
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setViewMode('browse');
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0284C7] dark:hover:border-[#00F2FE] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Library</span>
          </button>
          <span className="text-xs font-mono uppercase tracking-wider text-[#0284C7] dark:text-[#00F2FE]">
            Academic Library Publisher
          </span>
        </div>

        <div className="rounded-3xl bg-white dark:bg-[#0A192F] border border-slate-200 dark:border-slate-700 p-6 sm:p-8 shadow-lg space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Add Playlist, MP4 Recording, or Digital Book
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              Playlist links and video URLs automatically normalize into our embedded in-website theater, uploaded .mp4 recordings stream directly in-app, and books open inside the dedicated Sanctuary Reader.
            </p>
          </div>

          {/* Resource Kind Switcher */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                kind: 'playlist' as LibraryResourceKind,
                label: 'Playlist / Video Link',
                desc: 'YouTube playlist, Vimeo, Drive, Archive -> in-app player',
                icon: ListVideo,
              },
              {
                kind: 'recording' as LibraryResourceKind,
                label: 'Upload MP4 Recording',
                desc: 'Direct .mp4 video file streamed natively in website',
                icon: Video,
              },
              {
                kind: 'book' as LibraryResourceKind,
                label: 'Book / PDF Reader',
                desc: 'Upload .pdf or link text to open in Sanctuary Reader',
                icon: BookOpen,
              },
            ].map((opt) => {
              const Icon = opt.icon;
              const active = resourceKind === opt.kind;
              return (
                <button
                  key={opt.kind}
                  type="button"
                  onClick={() => {
                    setResourceKind(opt.kind);
                    setFormError(null);
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all space-y-1.5 ${
                    active
                      ? 'bg-[#00F2FE]/12 border-[#0284C7] dark:border-[#00F2FE] shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon
                      className={`w-4 h-4 ${
                        active ? 'text-[#0284C7] dark:text-[#00F2FE]' : 'text-slate-500'
                      }`}
                    />
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {opt.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmitResource} className="space-y-5">
            {/* Media Source / Direct File Upload Panel */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-[#0284C7] dark:text-[#00F2FE]" />
                  <span>
                    {resourceKind === 'playlist'
                      ? 'Playlist or Video URL (Auto-Converts for In-Website Player) *'
                      : resourceKind === 'recording'
                      ? 'Upload .MP4 Recording or Stream URL *'
                      : 'Upload .PDF Book or Paste Book Reader URL *'}
                  </span>
                </label>

                {resourceKind === 'recording' && (
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00F2FE]/15 hover:bg-[#00F2FE]/25 text-[#0284C7] dark:text-[#00F2FE] border border-[#00F2FE]/40 text-xs font-semibold cursor-pointer whitespace-nowrap">
                    {videoUploadPct !== null ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {videoUploadPct !== null ? `Uploading MP4 ${videoUploadPct}%` : 'Upload .MP4 Video'}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,.mp4"
                      onChange={handleMp4Upload}
                      disabled={videoUploadPct !== null}
                      className="sr-only"
                    />
                  </label>
                )}

                {resourceKind === 'book' && (
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 text-xs font-semibold cursor-pointer whitespace-nowrap">
                    {pdfUploadPct !== null ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileText className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {pdfUploadPct !== null ? `Uploading PDF ${pdfUploadPct}%` : 'Upload Book (.PDF)'}
                    </span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={handleBookPdfUpload}
                      disabled={pdfUploadPct !== null}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>

              <input
                type="text"
                required
                value={mediaUrl}
                onChange={(e) => {
                  setMediaUrl(e.target.value);
                  setStoragePath('');
                }}
                placeholder={
                  resourceKind === 'playlist'
                    ? 'https://www.youtube.com/playlist?list=... or video URL'
                    : resourceKind === 'recording'
                    ? 'Upload .mp4 above or paste direct .mp4 URL'
                    : 'Upload .pdf book above or paste Google Drive / Archive.org / PDF link'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-mono"
              />

              {liveEmbedPreview && (
                <div className="p-3 rounded-xl bg-sky-50/80 dark:bg-[#00F2FE]/10 border border-sky-200 dark:border-[#00F2FE]/30 text-[11px] space-y-1">
                  <div className="font-bold text-[#0284C7] dark:text-[#00F2FE] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{liveEmbedPreview.sourceLabel}</span>
                  </div>
                  <div className="font-mono text-slate-600 dark:text-slate-300 break-all">
                    In-Website Stream / Reader Target: {liveEmbedPreview.embedUrl}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Resource Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    resourceKind === 'book'
                      ? 'e.g. Al-Aqeedah Al-Wasitiyyah (Annotated PDF)'
                      : 'e.g. Complete Seerah Series (Makkan Period)'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Scholar / Author / Speaker
                </label>
                <input
                  type="text"
                  value={authorOrSpeaker}
                  onChange={(e) => setAuthorOrSpeaker(e.target.value)}
                  placeholder="Mustaqeem Shaikh"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Discipline / Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white"
                >
                  {LIBRARY_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {resourceKind === 'book' ? 'Pages / Format' : 'Episodes / Duration'}
                </label>
                <input
                  type="text"
                  value={durationOrPages}
                  onChange={(e) => setDurationOrPages(e.target.value)}
                  placeholder={resourceKind === 'book' ? 'e.g. 240 Pages · PDF' : 'e.g. 12 Lectures · 9h'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Link to Course (Optional)
                </label>
                <select
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white"
                >
                  <option value="">General Academy Library</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Summary &amp; Study Notes
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Key chapters, topics covered, or study guidance for students..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>

            {/* Upload Thumbnail */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="library-thumbnail-upload"
                  className="text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  Upload Thumbnail (Cover Art)
                </label>
                <label
                  htmlFor="library-thumbnail-upload"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00F2FE]/15 hover:bg-[#00F2FE]/25 text-[#0284C7] dark:text-[#00F2FE] border border-[#00F2FE]/40 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {thumbUploadPct !== null ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {thumbUploadPct !== null ? `Uploading ${thumbUploadPct}%` : 'Upload Thumbnail'}
                  </span>
                  <input
                    id="library-thumbnail-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/svg+xml"
                    onChange={handleThumbUpload}
                    disabled={thumbUploadPct !== null}
                    className="sr-only"
                  />
                </label>
              </div>
              <input
                type="text"
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="Generated thumbnail URL or fallback://course"
                className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white font-mono"
              />
              <div className="w-48 h-28 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900">
                <img
                  src={resolveMediaSrc(thumbnailUrl, 'course')}
                  alt="Library resource cover preview"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = resolveMediaSrc('fallback://course', 'course');
                  }}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {formError && (
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-500/40 text-xs text-rose-700 dark:text-rose-200">
                {formError}
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setViewMode('browse');
                }}
                className="px-4 py-2.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || videoUploadPct !== null || pdfUploadPct !== null || thumbUploadPct !== null}
                className="px-6 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 disabled:opacity-50 whitespace-nowrap"
              >
                {submitting ? 'Publishing...' : 'Publish to Library'}
              </button>
            </div>
          </form>
        </div>
      </motion.section>
    );
  }

  // ==================== FULL-PAGE IN-WEBSITE VIDEO / PLAYLIST PLAYER ====================
  if (viewMode === 'watch' && activeResource) {
    const normalized = convertMediaUrlToEmbed(activeResource.mediaUrl, activeResource.resourceKind);
    const playSrc = activeResource.embedUrl || normalized.embedUrl || activeResource.mediaUrl;
    const isNativeVideo =
      normalized.playerMode === 'native_video' ||
      playSrc.startsWith('/api/streams/') ||
      playSrc.toLowerCase().includes('.mp4');
    const upNext = resources.filter(
      (r) => r.id !== activeResource.id && (r.resourceKind === 'playlist' || r.resourceKind === 'recording')
    );

    return (
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="py-8 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-6 text-slate-900 dark:text-slate-100"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedResource(null);
              setViewMode('browse');
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0284C7] dark:hover:border-[#00F2FE] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Library</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono text-[#0284C7] dark:text-[#00F2FE]">
              {normalized.sourceLabel}
            </span>

            {isStaff && (
              pendingDeleteId === activeResource.id ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={deletingId === activeResource.id}
                    onClick={() => handleConfirmDelete(activeResource)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 whitespace-nowrap"
                  >
                    {deletingId === activeResource.id ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteId(null)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-medium whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPendingDeleteId(activeResource.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-semibold hover:bg-rose-500/20 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Theater Player Frame */}
        <div className="rounded-3xl overflow-hidden bg-slate-950 border border-slate-800 shadow-2xl">
          {isNativeVideo ? (
            <video
              key={activeResource.id}
              src={playSrc}
              poster={resolveMediaSrc(activeResource.thumbnailUrl, 'course')}
              controls
              controlsList="nodownload"
              disablePictureInPicture
              playsInline
              onContextMenu={(e) => e.preventDefault()}
              className="w-full aspect-video bg-black"
            />
          ) : (
            <iframe
              key={activeResource.id}
              src={playSrc}
              title={activeResource.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              className="w-full aspect-video bg-black border-0"
            />
          )}
        </div>

        {/* Details & Up Next */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 p-6 sm:p-7 rounded-3xl bg-white dark:bg-[#0A192F]/90 border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#0284C7] dark:text-[#00F2FE]">
              <span>{activeResource.resourceKind === 'playlist' ? 'Video Playlist Series' : 'MP4 Lecture Recording'}</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-600 dark:text-slate-300">{activeResource.category}</span>
              {activeResource.durationOrPages && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {activeResource.durationOrPages}
                  </span>
                </>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {activeResource.title}
            </h1>

            <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Presented by <span className="font-bold text-slate-900 dark:text-white">{activeResource.authorOrSpeaker}</span>
              {getCourseTitle(activeResource.courseId) && (
                <> · Linked Course: {getCourseTitle(activeResource.courseId)}</>
              )}
            </div>

            {activeResource.description && (
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800/80 whitespace-pre-line">
                {activeResource.description}
              </p>
            )}
          </div>

          <aside className="lg:col-span-4 p-5 rounded-3xl bg-white dark:bg-[#0A192F]/90 border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm">
            <div className="text-xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Continue Watching ({upNext.length})
            </div>
            {upNext.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No other playlists or lecture streams yet.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {upNext.slice(0, 8).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenResource(item)}
                    className="w-full p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 hover:bg-sky-50 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3 text-left transition-colors"
                  >
                    <img
                      src={resolveMediaSrc(item.thumbnailUrl, 'course')}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = resolveMediaSrc('fallback://course', 'course');
                      }}
                      className="w-20 h-12 rounded-lg object-cover shrink-0 bg-slate-900"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.authorOrSpeaker}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </aside>
        </div>
      </motion.section>
    );
  }

  // ==================== FULL-PAGE IN-WEBSITE BOOK READER ====================
  if (viewMode === 'read' && activeResource) {
    const normalized = convertMediaUrlToEmbed(activeResource.mediaUrl, 'book');
    const readerSrc = activeResource.embedUrl || normalized.embedUrl || activeResource.mediaUrl;
    const heightClass =
      readerSize === 'compact'
        ? 'h-[68vh]'
        : readerSize === 'expanded'
        ? 'h-[88vh]'
        : 'h-[78vh]';
    const otherBooks = resources.filter(
      (r) => r.id !== activeResource.id && r.resourceKind === 'book'
    );

    return (
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="py-8 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-5 text-slate-900 dark:text-slate-100"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedResource(null);
              setViewMode('browse');
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Library</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px]">
              {(['compact', 'standard', 'expanded'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setReaderSize(sz)}
                  className={`px-2.5 py-1 rounded-lg capitalize font-semibold whitespace-nowrap transition-colors ${
                    readerSize === sz
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>

            <a
              href={activeResource.mediaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0284C7] whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Original Source</span>
            </a>

            {isStaff && (
              pendingDeleteId === activeResource.id ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={deletingId === activeResource.id}
                    onClick={() => handleConfirmDelete(activeResource)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 whitespace-nowrap"
                  >
                    {deletingId === activeResource.id ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteId(null)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-medium whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPendingDeleteId(activeResource.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-semibold hover:bg-rose-500/20 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Sanctuary Book Metadata Header */}
        <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0A192F]/90 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-emerald-700 dark:text-emerald-400">
              <BookOpen className="w-4 h-4" />
              <span>Sanctuary Book Reader</span>
              <span aria-hidden="true">·</span>
              <span>{activeResource.category}</span>
              {activeResource.durationOrPages && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeResource.durationOrPages}</span>
                </>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              {activeResource.title}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Author / Compiler: <span className="font-semibold text-slate-800 dark:text-slate-200">{activeResource.authorOrSpeaker}</span>
              {activeResource.description ? ` — ${activeResource.description}` : ''}
            </p>
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1.5 shrink-0">
            <Maximize2 className="w-3.5 h-3.5" />
            <span>{normalized.sourceLabel}</span>
          </div>
        </div>

        {/* Embedded In-Website Book / PDF Viewport */}
        <div className="rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white shadow-2xl">
          <iframe
            key={`${activeResource.id}-${readerSize}`}
            src={readerSrc}
            title={activeResource.title}
            className={`w-full ${heightClass} border-0 bg-white`}
          />
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
          Reading directly inside Deen Hijrah Academia. If an external book publisher restricts inline previewing, use &ldquo;Open Original Source&rdquo; above.
        </p>

        {otherBooks.length > 0 && (
          <div className="pt-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              More Books &amp; Texts in Library
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {otherBooks.slice(0, 3).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handleOpenResource(b)}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#0A192F]/80 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/60 flex items-center gap-3 text-left transition-colors"
                >
                  <img
                    src={resolveMediaSrc(b.thumbnailUrl, 'course')}
                    alt={b.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = resolveMediaSrc('fallback://course', 'course');
                    }}
                    className="w-14 h-16 rounded-lg object-cover shrink-0 bg-slate-900"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                      {b.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {b.authorOrSpeaker} · {b.category}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </motion.section>
    );
  }

  // ==================== PUBLIC ACADEMIC LIBRARY BROWSE PAGE ====================
  const isFiltered =
    kindFilter !== 'all' || courseFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <section className="py-10 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#0284C7] dark:text-[#00F2FE]">
            <Library className="w-4 h-4" />
            <span>Scholastic Archive &amp; Reading Room</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Academic Library &amp; Resources
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
            Stream uploaded MP4 lecture recordings, watch curated playlist series inside the academy theater, and read classical PDF books directly in our Sanctuary Reader.
          </p>
        </div>

        {isStaff && (
          <button
            type="button"
            onClick={() => {
              resetAddForm();
              setViewMode('add');
            }}
            className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-950 bg-gradient-to-r from-[#00F2FE] to-[#10B981] hover:brightness-110 transition-all shadow-[0_0_16px_rgba(0,242,254,0.3)] flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Add Playlist, Recording, or Book</span>
          </button>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search playlists, recordings, books, authors, or disciplines..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-700/70 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#00F2FE]/70"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              aria-label="Filter by linked course"
              className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.title}
                </option>
              ))}
            </select>

            <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
              {filteredResources.length} of {resources.length} Items
            </div>

            {isFiltered && (
              <button
                type="button"
                onClick={() => {
                  setKindFilter('all');
                  setCourseFilter('all');
                  setSearchQuery('');
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Kind Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-xs w-fit">
          {[
            { key: 'all' as const, label: `All Resources (${counts.all})` },
            { key: 'playlist' as const, label: `Playlists (${counts.playlist})` },
            { key: 'recording' as const, label: `MP4 Recordings (${counts.recording})` },
            { key: 'book' as const, label: `Books & Texts (${counts.book})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setKindFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap font-medium ${
                kindFilter === tab.key
                  ? 'bg-[#00F2FE]/20 text-[#0284C7] dark:text-[#00F2FE] font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Resource Cards Bento Grid */}
      {filteredResources.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredResources.map((item) => {
            const isBook = item.resourceKind === 'book';
            const isPlaylist = item.resourceKind === 'playlist';
            const linkedTitle = getCourseTitle(item.courseId);

            return (
              <article
                key={item.id}
                className="group rounded-2xl bg-white dark:bg-[#0A192F]/85 border border-slate-200 dark:border-slate-800 hover:border-[#0284C7]/50 dark:hover:border-[#00F2FE]/50 overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-xl transition-all duration-200"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => handleOpenResource(item)}
                    className="relative w-full aspect-video bg-slate-950 block overflow-hidden text-left"
                  >
                    <img
                      src={resolveMediaSrc(item.thumbnailUrl, 'course')}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = resolveMediaSrc('fallback://course', 'course');
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                    <div className="absolute top-3 left-3 text-[11px] font-mono font-bold text-[#00F2FE] drop-shadow">
                      {isBook ? 'Book / PDF' : isPlaylist ? 'Video Playlist' : 'MP4 Recording'}
                    </div>
                    {item.durationOrPages && (
                      <div className="absolute bottom-2.5 right-3 text-[11px] font-mono text-white/90 tabular-nums">
                        {item.durationOrPages}
                      </div>
                    )}
                    <div className="absolute bottom-2.5 left-3 w-8 h-8 rounded-full bg-white/15 backdrop-blur-md border border-white/30 flex items-center justify-center text-white group-hover:bg-[#00F2FE] group-hover:text-slate-950 transition-colors">
                      {isBook ? <BookOpen className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </div>
                  </button>

                  <div className="p-5 space-y-2">
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {item.authorOrSpeaker} · {item.category}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                      {item.title}
                    </h3>
                    {linkedTitle && (
                      <div className="text-[11px] text-[#0284C7] dark:text-[#00F2FE] font-medium truncate">
                        Course: {linkedTitle}
                      </div>
                    )}
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {item.description ||
                        (isBook
                          ? 'Open directly inside the Sanctuary PDF & Digital Book Reader.'
                          : 'Watch directly inside the Deen Hijrah Academia embedded player.')}
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenResource(item)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                      isBook
                        ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                        : 'bg-[#00F2FE] hover:bg-[#00F2FE]/90 text-slate-950'
                    }`}
                  >
                    {isBook ? (
                      <>
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Read in Website</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>{isPlaylist ? 'Open Playlist' : 'Watch Recording'}</span>
                      </>
                    )}
                  </button>

                  {isStaff && (
                    pendingDeleteId === item.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => handleConfirmDelete(item)}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold whitespace-nowrap"
                        >
                          {deletingId === item.id ? '...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className="px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px] whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(item.id)}
                        title="Delete Resource"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 max-w-xl mx-auto space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#00F2FE]/10 text-[#0284C7] dark:text-[#00F2FE] flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            {isFiltered ? 'No Matching Library Resources' : 'Academic Library Ready for Resources'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {isFiltered
              ? 'No playlists, MP4 recordings, or books matched your active filters.'
              : 'Administrators and faculty can upload MP4 lecture recordings, playlist links, and PDF books so students can watch and read directly inside the website.'}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            {isFiltered && (
              <button
                type="button"
                onClick={() => {
                  setKindFilter('all');
                  setCourseFilter('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                Clear Filters
              </button>
            )}
            {isStaff && (
              <button
                type="button"
                onClick={() => {
                  resetAddForm();
                  setViewMode('add');
                }}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#00F2FE] to-[#10B981] text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add First Library Resource</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
