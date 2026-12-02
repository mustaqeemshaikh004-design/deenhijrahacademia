import { jsPDF } from 'jspdf';
import type { Course, StudentSubmission, User } from '../types';
import { getUserTimezoneShort } from './timezone';

export interface CourseCertificateInput {
  student: Pick<User, 'id' | 'firstName' | 'lastName' | 'email'>;
  course: Pick<
    Course,
    'id' | 'code' | 'title' | 'level' | 'instructorName' | 'durationLabel' | 'modules'
  >;
  completedModulesCount: number;
  totalModulesCount: number;
  submissions?: StudentSubmission[];
  issuedAt?: Date;
}

export interface GeneratedCertificateResult {
  fileName: string;
  certificateId: string;
  issuedDateLabel: string;
  studentName: string;
  courseTitle: string;
}

const CERT_LOGICAL_WIDTH = 2100;
const CERT_LOGICAL_HEIGHT = 1485; // 297:210 A4 Landscape ratio

function computeDeterministicHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

export function buildCertificateCredentialId(
  studentId: string,
  course: Pick<Course, 'id' | 'code'>
): string {
  const codeSlug = (course.code || 'DHA')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toUpperCase()
    .slice(0, 6) || 'DHA';
  const digest = computeDeterministicHash(`${studentId}::${course.id}`);
  return `DHA-${codeSlug}-${digest}`;
}

export function resolveCertificateStudentName(
  student: Pick<User, 'firstName' | 'lastName' | 'email'>
): string {
  const combined = `${student.firstName || ''} ${student.lastName || ''}`.trim();
  if (combined) return combined;
  if (student.email) {
    return student.email.split('@')[0] || student.email;
  }
  return 'Academy Scholar';
}

function sanitizePdfMetadataText(value: string | undefined | null): string {
  if (!value) return '';
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '')
    .trim();
}

function computeAverageCourseGrade(
  courseId: string,
  submissions: StudentSubmission[] = []
): number | null {
  const graded = submissions.filter(
    (s) =>
      s.courseId === courseId &&
      s.status === 'graded' &&
      typeof (s.grade ?? s.quizScore) === 'number'
  );
  if (graded.length === 0) return null;
  const earned = graded.reduce((sum, s) => sum + (s.grade ?? s.quizScore ?? 0), 0);
  const possible = graded.reduce((sum, s) => sum + Math.max(1, s.maxPoints || 100), 0);
  return possible > 0 ? Math.round((earned / possible) * 100) : null;
}

function drawEightPointRosette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strokeStyle: string,
  fillStyle?: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = 2.2;

  for (let rot = 0; rot < 2; rot++) {
    ctx.save();
    ctx.rotate((rot * Math.PI) / 4);
    const half = radius * 0.72;
    ctx.beginPath();
    ctx.rect(-half, -half, half * 2, half * 2);
    if (fillStyle && rot === 0) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    ctx.stroke();
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawAcademyWaxSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Scalloped metallic gold outer rim
  const teeth = 28;
  ctx.beginPath();
  for (let i = 0; i <= teeth * 2; i++) {
    const angle = (i * Math.PI) / teeth;
    const r = i % 2 === 0 ? radius : radius * 0.92;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();

  const goldGrad = ctx.createLinearGradient(-radius, -radius, radius, radius);
  goldGrad.addColorStop(0, '#E2BE63');
  goldGrad.addColorStop(0.5, '#C59B38');
  goldGrad.addColorStop(1, '#9A7420');
  ctx.fillStyle = goldGrad;
  ctx.fill();
  ctx.strokeStyle = '#7C5D16';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner midnight navy & emerald seal disk
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.77, 0, Math.PI * 2);
  ctx.fillStyle = '#0A192F';
  ctx.fill();
  ctx.strokeStyle = '#E8CC7D';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.65, 0, Math.PI * 2);
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Inner 8-point star emblem
  drawEightPointRosette(ctx, 0, -radius * 0.14, radius * 0.24, '#E8CC7D');

  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('VERIFIED', 0, radius * 0.23);

  ctx.fillStyle = '#34D399';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillText('DHA SEAL', 0, radius * 0.42);

  ctx.restore();
}

function fitSingleLineText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startFontSize: number,
  minFontSize: number,
  fontTemplate: (size: number) => string
): number {
  let size = startFontSize;
  while (size > minFontSize) {
    ctx.font = fontTemplate(size);
    if (ctx.measureText(text).width <= maxWidth) {
      return size;
    }
    size -= 2;
  }
  return minFontSize;
}

function wrapBalancedLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  if (ctx.measureText(text).width <= maxWidth) return [text];

  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      currentLine = candidate;
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
      if (lines.length === maxLines - 1) {
        // Append remainder to last allowed line
        const restIndex = words.indexOf(word);
        const tail = words.slice(restIndex).join(' ');
        lines.push(tail);
        return lines;
      }
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines.slice(0, maxLines);
}

/**
 * Renders the Deen Hijrah Academia Course Completion Certificate onto any HTML5 Canvas
 * preserving exact 2100x1485 landscape A4 proportions regardless of display pixel size.
 */
export function renderCourseCertificateCanvas(
  canvas: HTMLCanvasElement,
  input: CourseCertificateInput
): {
  certificateId: string;
  issuedDateLabel: string;
  studentName: string;
  courseTitle: string;
} {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('HTML5 Canvas 2D context is unavailable.');
  }

  // Ensure crisp internal backing resolution if caller did not explicitly size it
  if (canvas.width < 100 || canvas.height < 100) {
    canvas.width = CERT_LOGICAL_WIDTH;
    canvas.height = CERT_LOGICAL_HEIGHT;
  }

  const scaleX = canvas.width / CERT_LOGICAL_WIDTH;
  const scaleY = canvas.height / CERT_LOGICAL_HEIGHT;

  ctx.save();
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

  const W = CERT_LOGICAL_WIDTH;
  const H = CERT_LOGICAL_HEIGHT;
  const studentName = resolveCertificateStudentName(input.student);
  const courseTitle = (input.course.title || 'Academy Course').trim();
  const certificateId = buildCertificateCredentialId(input.student.id, input.course);
  const issuedDate = input.issuedAt || new Date();
  const tzShort = getUserTimezoneShort();
  const issuedDateLabel = `${issuedDate.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })} (${tzShort})`;
  const gradeAvg = computeAverageCourseGrade(input.course.id, input.submissions);

  // 1. Archival Ivory Backdrop + Subtle Corner Radial Luminance
  ctx.fillStyle = '#FCFBF7';
  ctx.fillRect(0, 0, W, H);

  const centerGlow = ctx.createRadialGradient(
    W / 2,
    H * 0.46,
    80,
    W / 2,
    H * 0.46,
    W * 0.62
  );
  centerGlow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  centerGlow.addColorStop(1, 'rgba(241, 245, 249, 0.55)');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 0, W, H);

  // Top & Bottom Accent Bands
  const headerBandGrad = ctx.createLinearGradient(0, 0, W, 0);
  headerBandGrad.addColorStop(0, '#0A192F');
  headerBandGrad.addColorStop(0.5, '#0F2942');
  headerBandGrad.addColorStop(1, '#0A192F');
  ctx.fillStyle = headerBandGrad;
  ctx.fillRect(0, 0, W, 28);
  ctx.fillRect(0, H - 22, W, 22);

  // 2. Outer Midnight Navy & Metallic Gold Architectural Frame
  ctx.strokeStyle = '#0A192F';
  ctx.lineWidth = 8;
  ctx.strokeRect(56, 56, W - 112, H - 112);

  ctx.strokeStyle = '#C59B38';
  ctx.lineWidth = 2.6;
  ctx.strokeRect(74, 74, W - 148, H - 148);

  ctx.strokeStyle = 'rgba(5, 150, 105, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(86, 86, W - 172, H - 172);

  // Corner Geometric Rosettes
  const cornerInset = 114;
  drawEightPointRosette(ctx, cornerInset, cornerInset, 34, '#C59B38', 'rgba(197, 155, 56, 0.12)');
  drawEightPointRosette(ctx, W - cornerInset, cornerInset, 34, '#C59B38', 'rgba(197, 155, 56, 0.12)');
  drawEightPointRosette(ctx, cornerInset, H - cornerInset, 34, '#C59B38', 'rgba(197, 155, 56, 0.12)');
  drawEightPointRosette(ctx, W - cornerInset, H - cornerInset, 34, '#C59B38', 'rgba(197, 155, 56, 0.12)');

  // 3. Institutional Masthead
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Top geometric crest divider
  drawEightPointRosette(ctx, W / 2, 160, 26, '#059669', 'rgba(16, 185, 129, 0.12)');
  ctx.strokeStyle = 'rgba(197, 155, 56, 0.65)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 220, 160);
  ctx.lineTo(W / 2 - 44, 160);
  ctx.moveTo(W / 2 + 44, 160);
  ctx.lineTo(W / 2 + 220, 160);
  ctx.stroke();

  ctx.fillStyle = '#0A192F';
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('DEEN HIJRAH ACADEMIA', W / 2, 234);

  ctx.fillStyle = '#059669';
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    'OFFICE OF ACADEMIC AFFAIRS  ·  OFFICIAL RECORD OF COMPLETION',
    W / 2,
    272
  );

  // Main Ceremonial Headline
  ctx.fillStyle = '#1E293B';
  ctx.font = '700 64px Georgia, "Times New Roman", serif';
  ctx.fillText('Certificate of Completion', W / 2, 378);

  // Hairline Accent Divider below Title
  ctx.strokeStyle = '#C59B38';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 280, 408);
  ctx.lineTo(W / 2 + 280, 408);
  ctx.stroke();

  // 4. Student Presentation Section
  ctx.fillStyle = '#475569';
  ctx.font = '500 24px "DM Sans", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('This official credential proudly certifies that', W / 2, 482);

  // Student Full Name (auto-fit width so long names never clip)
  const nameFontSize = fitSingleLineText(
    ctx,
    studentName,
    W - 360,
    84,
    42,
    (sz) => `700 ${sz}px Georgia, "Times New Roman", serif`
  );
  ctx.font = `700 ${nameFontSize}px Georgia, "Times New Roman", serif`;
  ctx.fillStyle = '#0A192F';
  ctx.fillText(studentName, W / 2, 588);

  // Gold underline beneath student's name
  const nameWidth = Math.min(W - 420, Math.max(460, ctx.measureText(studentName).width + 90));
  ctx.strokeStyle = '#C59B38';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - nameWidth / 2, 616);
  ctx.lineTo(W / 2 + nameWidth / 2, 616);
  ctx.stroke();

  // 5. Course Completion Statement & Course Title
  ctx.fillStyle = '#475569';
  ctx.font = '500 24px "DM Sans", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    'has diligently fulfilled all curriculum modules and mastery requirements for',
    W / 2,
    684
  );

  // Course Title (supports up to 2 balanced lines + dynamic scaling)
  let courseTitleSize = 48;
  ctx.font = `800 ${courseTitleSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  if (ctx.measureText(courseTitle).width > (W - 360) * 1.85) {
    courseTitleSize = 38;
    ctx.font = `800 ${courseTitleSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  }
  const titleLines = wrapBalancedLines(ctx, courseTitle, W - 360, 2);
  ctx.fillStyle = '#0284C7';
  if (titleLines.length === 1) {
    ctx.fillText(titleLines[0], W / 2, 766);
  } else {
    ctx.fillText(titleLines[0], W / 2, 750);
    ctx.fillText(titleLines[1], W / 2, 804);
  }

  // Quiet Unboxed Typographic Metadata Strip
  const metaY = titleLines.length > 1 ? 866 : 834;
  const metaParts = [
    `Course Code: ${input.course.code || 'DHA'}`,
    `Level: ${input.course.level || 'Scholar'}`,
    `Curriculum: ${input.completedModulesCount} of ${input.totalModulesCount} Modules Completed`,
  ];
  if (gradeAvg !== null) {
    metaParts.push(`Verified Standing: ${gradeAvg}%`);
  }
  ctx.fillStyle = '#334155';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillText(metaParts.join('  ·  '), W / 2, metaY);

  // 6. Bottom Signatory & Official Seal Strip
  const sigLineY = 1205;
  const leftSigX = 410;
  const rightSigX = W - 410;

  // Instructor Signature Column
  ctx.fillStyle = '#0A192F';
  ctx.font = 'italic 600 32px Georgia, "Times New Roman", serif';
  ctx.fillText(input.course.instructorName || 'Academy Faculty', leftSigX, sigLineY - 22);

  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(leftSigX - 210, sigLineY);
  ctx.lineTo(leftSigX + 210, sigLineY);
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(input.course.instructorName || 'Lead Instructor', leftSigX, sigLineY + 32);
  ctx.fillStyle = '#64748B';
  ctx.font = '500 16px "DM Sans", system-ui, sans-serif';
  ctx.fillText('Lead Course Instructor', leftSigX, sigLineY + 58);

  // Center Wax Seal
  drawAcademyWaxSeal(ctx, W / 2, sigLineY - 12, 92);

  // Chancellor Signature Column
  ctx.fillStyle = '#0A192F';
  ctx.font = 'italic 600 32px Georgia, "Times New Roman", serif';
  ctx.fillText('Mustaqeem Shaikh', rightSigX, sigLineY - 22);

  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(rightSigX - 210, sigLineY);
  ctx.lineTo(rightSigX + 210, sigLineY);
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Mustaqeem Shaikh', rightSigX, sigLineY + 32);
  ctx.fillStyle = '#64748B';
  ctx.font = '500 16px "DM Sans", system-ui, sans-serif';
  ctx.fillText('Academy Chancellor', rightSigX, sigLineY + 58);

  // Bottom Credential Footer Row
  ctx.fillStyle = '#475569';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`Credential ID: ${certificateId}`, 128, H - 110);

  ctx.textAlign = 'right';
  ctx.fillText(`Issued: ${issuedDateLabel}`, W - 128, H - 110);

  ctx.restore();

  return {
    certificateId,
    issuedDateLabel,
    studentName,
    courseTitle,
  };
}

function generateVectorFallbackPdf(
  doc: jsPDF,
  input: CourseCertificateInput,
  studentName: string,
  courseTitle: string,
  certificateId: string,
  issuedDateLabel: string
) {
  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm

  doc.setFillColor(252, 251, 247);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');
  doc.setDrawColor(10, 25, 47);
  doc.setLineWidth(1.4);
  doc.rect(10, 10, pageWidth - 20, pageHeight - 20);
  doc.setDrawColor(197, 155, 56);
  doc.setLineWidth(0.6);
  doc.rect(13, 13, pageWidth - 26, pageHeight - 26);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(10, 25, 47);
  doc.text('DEEN HIJRAH ACADEMIA', pageWidth / 2, 34, { align: 'center' });

  doc.setFont('times', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(30, 41, 59);
  doc.text('Certificate of Completion', pageWidth / 2, 56, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(71, 85, 105);
  doc.text('This certifies that', pageWidth / 2, 74, { align: 'center' });

  doc.setFont('times', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(10, 25, 47);
  doc.text(sanitizePdfMetadataText(studentName), pageWidth / 2, 92, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'has successfully completed all modules in the course',
    pageWidth / 2,
    110,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(2, 132, 199);
  doc.text(sanitizePdfMetadataText(courseTitle), pageWidth / 2, 126, {
    align: 'center',
    maxWidth: pageWidth - 50,
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    sanitizePdfMetadataText(
      `${input.course.code}  -  ${input.completedModulesCount}/${input.totalModulesCount} Modules Completed`
    ),
    pageWidth / 2,
    144,
    { align: 'center' }
  );

  doc.line(35, 174, 105, 174);
  doc.line(pageWidth - 105, 174, pageWidth - 35, 174);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(sanitizePdfMetadataText(input.course.instructorName), 70, 180, { align: 'center' });
  doc.text('Mustaqeem Shaikh', pageWidth - 70, 180, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Credential ID: ${certificateId}`, 18, pageHeight - 18);
  doc.text(sanitizePdfMetadataText(`Issued: ${issuedDateLabel}`), pageWidth - 18, pageHeight - 18, {
    align: 'right',
  });
}

/**
 * Generates and downloads a print-ready Landscape A4 PDF Certificate rendered via HTML5 Canvas + jsPDF.
 */
export async function generateCourseCertificatePdf(
  input: CourseCertificateInput
): Promise<GeneratedCertificateResult> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 250)),
    ]);
  }

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const issuedAt = input.issuedAt || new Date();
  const studentName = resolveCertificateStudentName(input.student);
  const courseTitle = (input.course.title || 'Academy Course').trim();
  const certificateId = buildCertificateCredentialId(input.student.id, input.course);
  const tzShort = getUserTimezoneShort();
  const issuedDateLabel = `${issuedAt.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })} (${tzShort})`;

  let renderedCanvas = false;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = CERT_LOGICAL_WIDTH;
    canvas.height = CERT_LOGICAL_HEIGHT;
    try {
      renderCourseCertificateCanvas(canvas, { ...input, issuedAt });
      const dataUrl = canvas.toDataURL('image/png', 1.0);
      doc.addImage(dataUrl, 'PNG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
      renderedCanvas = true;
    } catch {
      renderedCanvas = false;
    }
  }

  if (!renderedCanvas) {
    generateVectorFallbackPdf(
      doc,
      input,
      studentName,
      courseTitle,
      certificateId,
      issuedDateLabel
    );
  }

  doc.setProperties({
    title: sanitizePdfMetadataText(`Certificate of Completion - ${courseTitle}`),
    subject: sanitizePdfMetadataText(
      `Awarded to ${studentName} for completing ${courseTitle}`
    ),
    author: 'Deen Hijrah Academia',
    keywords: sanitizePdfMetadataText(
      `Deen Hijrah Academia, Certificate, ${input.course.code}, ${certificateId}`
    ),
    creator: 'Deen Hijrah Academia Canvas Certificate Engine',
  });

  const safeStudentSlug =
    studentName
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Student';
  const safeCourseSlug =
    (input.course.code || courseTitle)
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Course';
  const dateSlug = issuedAt.toISOString().slice(0, 10);
  const fileName = `Deen_Hijrah_Certificate_${safeStudentSlug}_${safeCourseSlug}_${dateSlug}.pdf`;

  doc.save(fileName);

  return {
    fileName,
    certificateId,
    issuedDateLabel,
    studentName,
    courseTitle,
  };
}
