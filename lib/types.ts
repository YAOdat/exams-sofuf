export type GradeLevel = "9a" | "10a";

export type QuestionType = "mcq" | "essay" | "fill_blank";

export interface McqOption {
  id?: string;
  option_text: string;
  is_correct: boolean;
  position: number;
}

export interface Question {
  id: string;
  type: QuestionType;
  prompt: string;
  mark: number;
  position: number;
  image_url?: string | null;
  correct_blank_answers?: string[] | null;
  mcq_options?: McqOption[];
}

export interface Exam {
  id: string;
  title: string;
  description: string;
  grade: GradeLevel;
  time_limit_minutes: number;
}

export interface AttemptPayload {
  attempt_id: string;
  access_token: string;
  exam: Exam;
  expires_at: string;
  server_now: string;
  answers: Record<string, { selected_option_id?: string; answer_text?: string }>;
  questions: Question[];
}
