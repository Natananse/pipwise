import { lessonSeasons } from './lessonAttempts';
import { lessons } from './lessons';

/** There is no completion timestamp on older installations. Project only
 * the verified course totals. Do not infer a date, grade, or learner name. */
export function courseCertificate(completed: readonly string[], am: boolean) {
  const saved = new Set(completed);
  if (!lessons.every(lesson => saved.has(lesson.id))) return null;
  const title = am ? 'የኮርስ ማጠናቀቂያ' : 'Course completion';
  const subtitle = am ? 'ማረጋገጫ' : 'certificate';
  const summary = am ? `${lessons.length} ትምህርቶች · ${lessonSeasons.length} ዙሮች` : `${lessons.length} lessons · ${lessonSeasons.length} seasons`;
  const practice = am ? 'የግብይት ልምምድ' : 'Trading simulator';
  const disclaimer = am ? 'ለትምህርት ብቻ። የሙያ ብቃትን አያረጋግጥም።' : 'Educational use only. No professional accreditation.';
  const caption = ['PipWise · ' + practice, title + ' ' + subtitle, summary, disclaimer].join('\n');
  return { title, subtitle, summary, practice, disclaimer, caption, name: 'PipWise-course-' + (am ? 'am' : 'en') + '.png' };
}
