import React from 'react';
import { BookOpen, Layers, Plus, Trash2 } from 'lucide-react';
import type { Course, CourseModule } from '../types';

export interface CourseInfoDraft {
  subtitle: string;
  extendedOverview: string;
  outcomesText: string;
  prerequisitesText: string;
  targetAudience: string;
  textbooksText: string;
  language: string;
  tuitionLabel: string;
  tuitionNote: string;
  scheduleSummary: string;
  certificationPolicy: string;
  modules: CourseModule[];
}

export function createEmptyCourseInfoDraft(): CourseInfoDraft {
  return {
    subtitle: '',
    extendedOverview: '',
    outcomesText: '',
    prerequisitesText: '',
    targetAudience: '',
    textbooksText: '',
    language: 'English · Classical Arabic Terminology',
    tuitionLabel: '$0 Free',
    tuitionNote: '100% Free Scholarship · Zero Hidden Tuition',
    scheduleSummary: '',
    certificationPolicy:
      'Complete all syllabus modules and assessments to unlock an Academy PDF Certificate.',
    modules: [],
  };
}

export function courseToInfoDraft(course: Course): CourseInfoDraft {
  return {
    subtitle: course.subtitle || '',
    extendedOverview: course.extendedOverview || '',
    outcomesText: Array.isArray(course.outcomes) ? course.outcomes.join('\n') : '',
    prerequisitesText: Array.isArray(course.prerequisites)
      ? course.prerequisites.join('\n')
      : '',
    targetAudience: course.targetAudience || '',
    textbooksText: Array.isArray(course.textbooksAndSources)
      ? course.textbooksAndSources.join('\n')
      : '',
    language: course.language || 'English · Classical Arabic Terminology',
    tuitionLabel: course.tuitionLabel || '$0 Free',
    tuitionNote:
      course.tuitionNote || '100% Free Scholarship · Zero Hidden Tuition',
    scheduleSummary: course.scheduleSummary || '',
    certificationPolicy:
      course.certificationPolicy ||
      'Complete all syllabus modules and assessments to unlock an Academy PDF Certificate.',
    modules: Array.isArray(course.modules)
      ? course.modules.map((m) => ({
          ...m,
          learningObjectives: Array.isArray(m.learningObjectives)
            ? [...m.learningObjectives]
            : [],
        }))
      : [],
  };
}

function splitNonEmptyLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function infoDraftToCoursePatch(draft: CourseInfoDraft): Partial<Course> {
  return {
    subtitle: draft.subtitle.trim() || undefined,
    extendedOverview: draft.extendedOverview.trim() || undefined,
    outcomes: splitNonEmptyLines(draft.outcomesText),
    prerequisites: splitNonEmptyLines(draft.prerequisitesText),
    targetAudience: draft.targetAudience.trim() || undefined,
    textbooksAndSources: splitNonEmptyLines(draft.textbooksText),
    language: draft.language.trim() || undefined,
    tuitionLabel: draft.tuitionLabel.trim() || '$0 Free',
    tuitionNote: draft.tuitionNote.trim() || undefined,
    scheduleSummary: draft.scheduleSummary.trim() || undefined,
    certificationPolicy: draft.certificationPolicy.trim() || undefined,
    modules: draft.modules
      .filter((m) => m.title.trim())
      .map((m, idx) => ({
        id: m.id || `mod-${Date.now()}-${idx + 1}`,
        title: m.title.trim(),
        description: m.description.trim(),
        learningObjectives: (m.learningObjectives || [])
          .map((o) => o.trim())
          .filter(Boolean),
        instructorNotes: m.instructorNotes.trim(),
        lecturesCount: Math.max(1, Number(m.lecturesCount) || 1),
      })),
  };
}

interface RichCourseInfoFieldsProps {
  draft: CourseInfoDraft;
  onChange: (next: CourseInfoDraft) => void;
}

export const RichCourseInfoFields: React.FC<RichCourseInfoFieldsProps> = ({
  draft,
  onChange,
}) => {
  const updateField = <K extends keyof CourseInfoDraft>(
    key: K,
    value: CourseInfoDraft[K]
  ) => {
    onChange({ ...draft, [key]: value });
  };

  const handleAddModule = () => {
    const nextIndex = draft.modules.length + 1;
    const newMod: CourseModule = {
      id: `mod-${Date.now()}-${nextIndex}`,
      title: `Module ${String(nextIndex).padStart(2, '0')}: `,
      description: '',
      learningObjectives: [],
      instructorNotes: '',
      lecturesCount: 3,
    };
    updateField('modules', [...draft.modules, newMod]);
  };

  const handleUpdateModule = (idx: number, patch: Partial<CourseModule>) => {
    const updated = draft.modules.map((m, i) =>
      i === idx ? { ...m, ...patch } : m
    );
    updateField('modules', updated);
  };

  const handleRemoveModule = (idx: number) => {
    updateField(
      'modules',
      draft.modules.filter((_, i) => i !== idx)
    );
  };

  return (
    <div className="space-y-5">
      {/* Rich Course Prospectus & Box Details */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold text-[#0284C7] dark:text-[#00F2FE]">
          <BookOpen className="w-4 h-4" />
          <span>Detailed Course Prospectus &amp; Catalog Boxes</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Course Subtitle / Hook
            </label>
            <input
              type="text"
              value={draft.subtitle}
              onChange={(e) => updateField('subtitle', e.target.value)}
              placeholder="e.g. Textual Analysis from Makkah to Madinah"
              className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Instruction Language
            </label>
            <input
              type="text"
              value={draft.language}
              onChange={(e) => updateField('language', e.target.value)}
              placeholder="e.g. English · Arabic Terms"
              className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Tuition Box Label
            </label>
            <input
              type="text"
              value={draft.tuitionLabel}
              onChange={(e) => updateField('tuitionLabel', e.target.value)}
              placeholder="e.g. $0 Free"
              className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Tuition Note
            </label>
            <input
              type="text"
              value={draft.tuitionNote}
              onChange={(e) => updateField('tuitionNote', e.target.value)}
              placeholder="e.g. 100% Free Scholarship · Full Portal Access"
              className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Class Format &amp; Schedule Summary
            </label>
            <input
              type="text"
              value={draft.scheduleSummary}
              onChange={(e) => updateField('scheduleSummary', e.target.value)}
              placeholder="e.g. Live Saturdays + On-Demand MP4 Archive"
              className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Target Audience (Who Should Join)
            </label>
            <input
              type="text"
              value={draft.targetAudience}
              onChange={(e) => updateField('targetAudience', e.target.value)}
              placeholder="e.g. Seekers of classical grounding and university students"
              className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Extended Course Prospectus / Deep Overview
          </label>
          <textarea
            rows={3}
            value={draft.extendedOverview}
            onChange={(e) => updateField('extendedOverview', e.target.value)}
            placeholder="Full scholarly background, methodology, weekly study expectations..."
            className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Learning Outcomes (one per line)
            </label>
            <textarea
              rows={4}
              value={draft.outcomesText}
              onChange={(e) => updateField('outcomesText', e.target.value)}
              placeholder={'Analyze primary texts\nMaster classical terminology\nComplete capstone project'}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Prerequisites (one per line)
            </label>
            <textarea
              rows={4}
              value={draft.prerequisitesText}
              onChange={(e) => updateField('prerequisitesText', e.target.value)}
              placeholder={'Ability to read Arabic script\nWeekly live or replay commitment'}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Textbooks &amp; Sources (one per line)
            </label>
            <textarea
              rows={4}
              value={draft.textbooksText}
              onChange={(e) => updateField('textbooksText', e.target.value)}
              placeholder={'Al-Sirah al-Nabawiyyah\nAcademy Workbook PDF'}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Certification Policy
          </label>
          <input
            type="text"
            value={draft.certificationPolicy}
            onChange={(e) => updateField('certificationPolicy', e.target.value)}
            placeholder="Requirements to earn the signed PDF completion certificate"
            className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Interactive Syllabus Modules Builder */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0284C7] dark:text-[#00F2FE]">
            <Layers className="w-4 h-4" />
            <span>Syllabus Modules ({draft.modules.length})</span>
          </div>
          <button
            type="button"
            onClick={handleAddModule}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#00F2FE] text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#00F2FE]" />
            <span>Add Syllabus Module</span>
          </button>
        </div>

        {draft.modules.length === 0 ? (
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            No custom syllabus modules added yet. Add modules above or leave empty on new courses to generate a starter module automatically.
          </div>
        ) : (
          <div className="space-y-3">
            {draft.modules.map((mod, idx) => (
              <div
                key={mod.id || idx}
                className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-bold text-[#0284C7] dark:text-[#00F2FE] tabular-nums">
                    Module {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveModule(idx)}
                    className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      value={mod.title}
                      onChange={(e) =>
                        handleUpdateModule(idx, { title: e.target.value })
                      }
                      placeholder="Module Title"
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={mod.lecturesCount}
                      onChange={(e) =>
                        handleUpdateModule(idx, {
                          lecturesCount: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      title="Lectures in this module"
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                </div>

                <textarea
                  rows={2}
                  value={mod.description}
                  onChange={(e) =>
                    handleUpdateModule(idx, { description: e.target.value })
                  }
                  placeholder="Module description & study scope..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <textarea
                    rows={2}
                    value={(mod.learningObjectives || []).join('\n')}
                    onChange={(e) =>
                      handleUpdateModule(idx, {
                        learningObjectives: e.target.value.split('\n'),
                      })
                    }
                    placeholder="Learning objectives (one per line)..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                  <textarea
                    rows={2}
                    value={mod.instructorNotes}
                    onChange={(e) =>
                      handleUpdateModule(idx, { instructorNotes: e.target.value })
                    }
                    placeholder="Instructor notes & reading focus..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
