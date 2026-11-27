export type ErrorCategory = "계산 오류" | "논리 오류" | "표기/조건 오류";

export type MarkStyle = "underline" | "check" | "both";

export type OverallStatus = "correct" | "needs_review" | "unreadable";

export interface DetectedError {
  id: string;
  stepLabel: string;
  category: ErrorCategory;
  /** Fine-grained pattern tag for error statistics (e.g. 부호·괄호 실수) */
  mistakePattern?: string;
  /** Normalized [ymin, xmin, ymax, xmax] in 0..1000 */
  box: [number, number, number, number];
}

export interface MathCheckResult {
  hasErrors: boolean;
  overallStatus: OverallStatus;
  summaryLabel: string;
  errors: DetectedError[];
}

export interface SavedSubmission {
  id: string;
  title: string;
  imageDataUrl: string;
  mimeType: string;
  createdAt: number;
  updatedAt: number;
  result: MathCheckResult;
  preferredMarkStyle: MarkStyle;
}

export interface StudyAdvice {
  headline: string;
  diagnosis: string;
  tips: string[];
  checklist: string;
  generatedAt: number;
  errorCountSnapshot: number;
}
