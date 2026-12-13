import { initialProgress, validProgress } from './lessonAttempts';
import { useLearnerRecord } from './learnerRecords';

export function useLessonProgress() {
  return useLearnerRecord('lessons.v1', initialProgress, validProgress);
}
