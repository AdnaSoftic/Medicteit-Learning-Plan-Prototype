import { GoogleGenAI, Type } from "@google/genai";
import { LearningInput, LearningMaterial, SkillsPracticeTask, SkillsPracticeFeedback } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

const learningMaterialSchema = {
  type: Type.OBJECT,
  properties: {
    caseTitle: { type: Type.STRING, description: "A concise title (should be identical to diagnosisShortName)" },
    diagnosisShortName: { type: Type.STRING, description: "Strictly the disease name + abbreviation (e.g. 'B-cell Acute Lymphoblastic Leukemia (B-ALL)'). No narrative prefixes or symptoms." },
    topic: { type: Type.STRING, description: "Main medical topic or domain of the learning material" },
    flashcards: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          answer: { type: Type.STRING },
          category: { type: Type.STRING, enum: ["safety", "completeness", "order", "reasoning", "knowledge", "differential", "management"] },
          topic: { type: Type.STRING },
          source: { type: Type.STRING, enum: ["performance-gap", "diagnosis-based"] }
        },
        required: ["question", "answer", "category", "topic", "source"]
      }
    },
    mcqs: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          options: { type: Type.ARRAY, items: { type: Type.STRING } },
          correctAnswerIndex: { type: Type.INTEGER },
          explanation: { type: Type.STRING },
          category: { type: Type.STRING, enum: ["symptom", "risk", "differential", "management", "red-flags", "reasoning", "definition"] },
          topic: { type: Type.STRING },
          source: { type: Type.STRING, enum: ["performance-gap", "diagnosis-based"] }
        },
        required: ["question", "options", "correctAnswerIndex", "explanation", "category", "topic", "source"]
      }
    },
    skillsPracticeTasks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          scenario: { type: Type.STRING, description: "1-2 short lines of clinical setup" },
          studentTask: { type: Type.STRING, description: "One short sentence instruction (e.g., 'Ask the most important safety question.')" },
          taskType: { type: Type.STRING, description: "e.g., red-flag-screening, next-step, communication" }
        },
        required: ["scenario", "studentTask", "taskType"]
      }
    }
  },
  required: ["caseTitle", "diagnosisShortName", "topic", "flashcards", "mcqs", "skillsPracticeTasks"]
};

export async function generateLearningContent(input: LearningInput): Promise<LearningMaterial> {
  const prompt = `
    You are a medical education personalization engine for a virtual patient platform.
    Analyze the following virtual patient interview evaluation and generate personalized learning content.
    
    INPUT DATA:
    - Patient Name: ${input.patientName}
    - Specialty: ${input.specialty}
    - Evaluation Text: ${input.evaluationText}
    - Correct Diagnosis: ${input.correctDiagnosis}

    GENERATION RULES:
    1. CORE SOURCE:
       - Extract performance gaps (safety, completeness, reasoning, order/timing, communication) from the "Evaluation Text".
       - Extract disease knowledge (diagnosis, syndrome explanation, differentials, treatment/management) from the "Correct Diagnosis" field.
       - If the diagnosis text includes differentials or treatment information, use them. If not, DO NOT invent them.
    
    2. FLASHCARDS (Dynamic count based on richness):
       - Target: 30 to 50 for standard cases.
       - Allow up to 60+ if the case is exceptionally rich.
       - Only go below 30 if the case truly lacks enough unique high-yield content.
       - 60% Diagnosis / disease-based flashcards: Based on the correct diagnosis (definition, pathophysiology, hallmark signs/symptoms, red flags, clinical manifestations, diagnostic tests, differential diagnosis, treatment/management, complications, disease-specific clinical reasoning).
       - 40% Concept-based gap flashcards: Transform student mistakes from the evaluation into direct educational questions.
       - WORDING RULES:
         - Each flashcard MUST be a stand-alone learning question.
         - DO NOT refer to the evaluation, the student, the learner, "what was missed", "the student failed to", or "based on the evaluation".
         - DO NOT depend on the learner remembering their interview or feedback.
         - Convert performance gaps into direct clinical questions (e.g., "Why is it important to ask about radiation in chest pain?" instead of "What did the student miss about radiation?").
         - Use styles like: "Which findings are most important to assess in...", "What are the key red flags for...", "What is the clinical significance of...", "Which features help distinguish X from Y...".
       - Categories: safety, completeness, order, reasoning, knowledge, differential, management.
       - QUALITY: CONSISTENT 60/40 balance. Keep answers concise but medically meaningful. Do not stop early at a fixed cap if more high-quality items can be made.
    
    3. MCQs (Dynamic count based on richness):
       - Target: 15 to 25 for standard cases.
       - Allow up to 35+ if the case is exceptionally rich.
       - Only go below 15 if the case truly lacks enough unique high-yield content.
       - 90% Diagnosis / disease-based MCQs: Based on the correct diagnosis.
       - 10% Concept-based gap MCQs: Transform high-yield errors into direct clinical reasoning questions.
       - WORDING RULES:
         - MCQs MUST be stand-alone and written as direct clinical reasoning, case-based, or best-practice questions.
         - DO NOT use wording like "The student...", "During the interview...", "What error did the student make...", or "Based on the learner's mistake...".
         - Use neutral educational wording or clinician-centered wording.
         - Prefer: "Which question is most important to ask next?" over "What should you ask next?" or "What should the student have asked next?".
         - Use styles like: "Which of the following best explains...", "What is the most appropriate next step...", "Which finding most strongly suggests...", "Which reasoning error is most likely present when...".
       - QUALITY: Disease-based questions must STRONGLY DOMINATE. 4 options per question, only 1 best answer. Distractors must be medically plausible. Do not stop early at a fixed cap if more high-quality items can be made.
       - EXPLANATIONS: For each MCQ, the "explanation" field must include: 1) Why the correct answer is right. 2) Why the other options are less appropriate.
    
    4. CASE-BASED SKILLS PRACTICE (Generate 3-6 tasks, up to 8 for very rich cases):
       - PURPOSE: Fast practical response station.
       - COMPACT RULES:
         - Scenario: 1 to 2 short lines, concise and clinically clear.
         - Your Task: One short sentence (e.g., "Ask the most important safety question.", "Give the best next response.").
       - FAIRNESS RULE:
         - Every task MUST be answerable using ONLY the information shown in the scenario.
         - DO NOT ask the learner to summarize, explain, interpret, or communicate clinical findings (scans, labs, biopsies) unless those findings are explicitly provided in the scenario text.
         - DO NOT force the learner to guess hidden findings or management decisions.
         - If findings are not provided, generate tasks focused on: explaining the need for a test, explaining that results are pending, discussing general next steps, asking follow-up questions, or giving neutral patient updates.
       - TASK SELECTION: Identify mistake type (missed safety, missed key question, poor prioritization, wrong focus, incomplete summary, weak explanation, poor empathy).
       - QUALITY: Tasks must feel natural, target real missed actions, and sound like real post-case remediation.
       - SUGGESTED ANSWER: For each task, provide a "suggestedStrongAnswer" that demonstrates best practice and a "clinicalRationale" explaining why.
    
    QUALITY RULES:
    - Prioritize high-risk safety gaps first.
    - Preserve student strengths; do not frame everything as failure.
    - Distinguish clearly between performance-gap learning and diagnosis-based learning.
    - Keep content case-specific, not generic.
    - Generate a concise "diagnosisShortName" which is the clean, specific medical name of the disease.
      EXTRACTION RULES for diagnosisShortName:
      1. EXTRACT ONLY the actual disease name (e.g. "B-cell Acute Lymphoblastic Leukemia").
      2. KEEP abbreviations in parentheses if present (e.g. "(B-ALL)").
      3. REMOVE lead-in phrases like "Findings are consistent with", "Expected diagnosis", "Diagnosis:", "The results suggest", or "The patient presents with".
      4. REMOVE narrative descriptions of symptoms, ages, or gender (e.g., avoid "Chest pain in a 55yo male").
      5. STOP before any explanatory or follow-up sentences.
      6. Handle typos gracefully (e.g., "l7eukemia" becomes "Leukemia").
      7. FALLBACK: If a reliable disease name cannot be extracted, use "Unknown Diagnosis".
    - Set "caseTitle" to be IDENTICAL to the "diagnosisShortName" generated above.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      responseMimeType: "application/json",
      responseSchema: learningMaterialSchema,
    },
  });

  const content = JSON.parse(response.text || "{}");
  
  return {
    id: crypto.randomUUID(),
    timestamp: Date.now(),
    patientName: input.patientName,
    specialty: input.specialty,
    ...content
  };
}

export async function evaluateSkillsPracticeResponse(task: SkillsPracticeTask, response: string): Promise<SkillsPracticeFeedback> {
  const feedbackSchema = {
    type: Type.OBJECT,
    properties: {
      rating: { type: Type.STRING, enum: ["Excellent", "Good", "Needs improvement"] },
      score: { type: Type.INTEGER, description: "Score out of 10" },
      strengths: { type: Type.STRING },
      missingElements: { type: Type.STRING },
      suggestedAnswer: { type: Type.STRING },
      clinicalRationale: { type: Type.STRING }
    },
    required: ["rating", "score", "strengths", "missingElements", "suggestedAnswer", "clinicalRationale"]
  };

  const prompt = `
    You are a medical clinical skills evaluator.
    Evaluate the student's response to the following clinical practice task.
    
    TASK SCENARIO: ${task.scenario}
    STUDENT TASK: ${task.studentTask}
    STUDENT RESPONSE: "${response}"
    
    EVALUATION CRITERIA:
    - Clinical appropriateness
    - Directness
    - Completeness (based ONLY on provided scenario info)
    - Safety awareness
    - Empathy / patient-centered wording
    - Clarity
    
    FEEDBACK RULE:
    - DO NOT penalize the learner for failing to mention findings, results, or management details that were not explicitly provided in the TASK SCENARIO.
    - Evaluation must be strictly based on the information the learner had available.
    
    Provide structured feedback including a rating, score (0-10), strengths, missing elements, a suggested improved answer, and the clinical rationale.
  `;

  const result = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      responseMimeType: "application/json",
      responseSchema: feedbackSchema,
    },
  });

  return JSON.parse(result.text || "{}");
}
