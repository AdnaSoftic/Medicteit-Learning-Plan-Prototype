export interface LearningInput {
  patientName: string;
  specialty: string;
  evaluationText: string;
  correctDiagnosis: string;
}

export interface Flashcard {
  id: string;
  question: string;
  answer: string;
  category: 'safety' | 'completeness' | 'order' | 'reasoning' | 'knowledge' | 'differential' | 'management';
  topic: string;
  source: 'performance-gap' | 'diagnosis-based';
}

export interface MCQ {
  id: string;
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
  category: 'symptom' | 'risk' | 'differential' | 'management' | 'red-flags' | 'reasoning' | 'definition';
  topic: string;
  source: 'performance-gap' | 'diagnosis-based';
}

export interface SkillsPracticeTask {
  id: string;
  scenario: string;
  studentTask: string;
  taskType: string;
}

export interface SkillsPracticeFeedback {
  rating: 'Excellent' | 'Good' | 'Needs improvement';
  score: number;
  strengths: string;
  missingElements: string;
  suggestedAnswer: string;
  clinicalRationale: string;
}

export interface LearningMaterial {
  id: string;
  timestamp: number;
  patientName: string;
  diagnosisShortName: string;
  caseTitle: string;
  specialty: string;
  topic: string;
  flashcards: Flashcard[];
  mcqs: MCQ[];
  skillsPracticeTasks: SkillsPracticeTask[];
}
