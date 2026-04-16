import React, { useState, useEffect } from 'react';
import { 
  Brain, 
  ChevronRight,
  ChevronLeft,
  ClipboardCheck, 
  GraduationCap, 
  History, 
  Search, 
  AlertCircle,
  CheckCircle2,
  XCircle,
  Trash2,
  Lightbulb,
  Loader2,
  Activity,
  Target,
  Mic,
  Square,
  Star,
  X,
  User
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LearningInput, 
  LearningMaterial, 
  Flashcard, 
  MCQ, 
  SkillsPracticeTask, 
  SkillsPracticeFeedback
} from './types';
import { generateLearningContent, evaluateSkillsPracticeResponse } from './services/geminiService';
import { cn } from './lib/utils';

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitVoiceRecognition: any;
    webkitSpeechRecognition: any;
  }
}

interface StudyProgress {
  flashcards: {
    viewedIndices: number[];
    reviewIndices: number[];
    lastSessionCount?: number;
  };
  mcqs: {
    answeredIndices: number[];
    results: { [index: number]: { selected: number; isCorrect: boolean } };
    lastSessionCount?: number;
    lastAccuracy?: number;
  };
  coaching: {
    completedIndices: number[];
    results: { [index: number]: { response: string; feedback: SkillsPracticeFeedback } };
  };
  lastOpened?: number;
}

export default function App() {
  const [input, setInput] = useState<LearningInput>({
    patientName: '',
    specialty: '',
    evaluationText: '',
    correctDiagnosis: ''
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentMaterial, setCurrentMaterial] = useState<LearningMaterial | null>(null);
  const [archive, setArchive] = useState<LearningMaterial[]>([]);
  const [activeTab, setActiveTab] = useState<'create' | 'learning' | 'archive'>('create');
  const [learningSubTab, setLearningSubTab] = useState<'dashboard' | 'flashcards' | 'mcqs' | 'coaching'>('dashboard');
  
  // Session Setup States
  const [showSetup, setShowSetup] = useState<'flashcards' | 'mcqs' | null>(null);
  const [sessionSizeInput, setSessionSizeInput] = useState('');
  const [sessionIndices, setSessionIndices] = useState<number[]>([]);
  
  // Study Progress States
  const [currentFlashcardIndex, setCurrentFlashcardIndex] = useState(0);
  const [currentMcqIndex, setCurrentMcqIndex] = useState(0);
  const [currentTaskIndex, setCurrentTaskIndex] = useState(0);
  const [progress, setProgress] = useState<{ [materialId: string]: StudyProgress }>({});
  
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if typing in an input or textarea
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
        return;
      }

      if (activeTab === 'learning' && learningSubTab !== 'dashboard') {
        if (learningSubTab === 'flashcards') {
          if (e.key === 'ArrowRight') {
            const idx = sessionIndices[currentFlashcardIndex];
            const viewed = progress[currentMaterial?.id || '']?.flashcards?.viewedIndices || [];
            if (currentMaterial && !viewed.includes(idx)) {
              updateProgress(currentMaterial.id, 'flashcards', { viewedIndices: [...viewed, idx] });
            }
            setCurrentFlashcardIndex(prev => Math.min(sessionIndices.length - 1, prev + 1));
          }
          if (e.key === 'ArrowLeft') setCurrentFlashcardIndex(prev => Math.max(0, prev - 1));
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            const flipEvent = new CustomEvent('flip-flashcard');
            window.dispatchEvent(flipEvent);
          }
        } else if (learningSubTab === 'mcqs') {
          if (e.key === 'ArrowRight') setCurrentMcqIndex(prev => Math.min(sessionIndices.length, prev + 1));
          if (e.key === 'ArrowLeft') setCurrentMcqIndex(prev => Math.max(0, prev - 1));
        } else if (learningSubTab === 'coaching') {
          if (e.key === 'ArrowRight') setCurrentTaskIndex(prev => Math.min((currentMaterial?.skillsPracticeTasks.length || 1) - 1, prev + 1));
          if (e.key === 'ArrowLeft') setCurrentTaskIndex(prev => Math.max(0, prev - 1));
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, learningSubTab, currentFlashcardIndex, currentMcqIndex, currentTaskIndex, sessionIndices, currentMaterial, progress]);

  useEffect(() => {
    // PROTOTYPE: Using localStorage for persistence.
    // FUTURE: Replace localStorage with backend persistence (e.g., Firestore or Medicteit API).
    const savedArchive = localStorage.getItem('medicteit_archive');
    if (savedArchive) {
      setArchive(JSON.parse(savedArchive));
    }
    const savedProgress = localStorage.getItem('medicteit_progress');
    if (savedProgress) {
      setProgress(JSON.parse(savedProgress));
    }
  }, []);

  const updateProgress = (materialId: string, type: 'flashcards' | 'mcqs' | 'coaching' | 'lastOpened', data: any) => {
    // PROTOTYPE: Progress is tracked using indices.
    // FUTURE: Migrate from index-based tracking to stable item IDs for better reliability.
    const newProgress = {
      ...progress,
      [materialId]: {
        ...progress[materialId] || { 
          flashcards: { viewedIndices: [], reviewIndices: [] }, 
          mcqs: { answeredIndices: [], results: {} },
          coaching: { completedIndices: [], results: {} }
        },
        ...(type === 'lastOpened' ? { lastOpened: data } : {
          [type]: {
            ...progress[materialId]?.[type] || (
              type === 'flashcards' ? { viewedIndices: [], reviewIndices: [] } : 
              type === 'mcqs' ? { answeredIndices: [], results: {} } : 
              { completedIndices: [], results: {} }
            ),
            ...data
          }
        })
      }
    };
    setProgress(newProgress);
    localStorage.setItem('medicteit_progress', JSON.stringify(newProgress));
  };

  const saveToArchive = (material: LearningMaterial) => {
    // PROTOTYPE: Archive currently uses local matching only.
    // FUTURE: Replace with real studentId + caseId matching from Medicteit.

    const existingIndex = archive.findIndex(item => 
      item.patientName === material.patientName && 
      item.diagnosisShortName === material.diagnosisShortName && 
      item.specialty === material.specialty
    );
    
    const finalMaterial = existingIndex >= 0 ? { ...material, id: archive[existingIndex].id } : material;
    
    setArchive(prev => {
      let newArchive;
      if (existingIndex >= 0) {
        newArchive = [...prev];
        newArchive[existingIndex] = finalMaterial;
      } else {
        newArchive = [finalMaterial, ...prev];
      }
      localStorage.setItem('medicteit_archive', JSON.stringify(newArchive));
      return newArchive;
    });
    
    return finalMaterial;
  };

  const removeFromArchive = (id: string) => {
    const newArchive = archive.filter(item => item.id !== id);
    setArchive(newArchive);
    localStorage.setItem('medicteit_archive', JSON.stringify(newArchive));
  };

  const handleGenerate = async () => {
    if (!input.patientName || !input.specialty || !input.evaluationText || !input.correctDiagnosis) {
      alert("Please provide patient name, specialty, evaluation text, and correct diagnosis.");
      return;
    }
    setIsGenerating(true);
    try {
      const material = await generateLearningContent(input);
      const savedMaterial = saveToArchive(material);
      
      setCurrentMaterial(savedMaterial);
      setCurrentFlashcardIndex(0);
      setCurrentMcqIndex(0);
      setCurrentTaskIndex(0);
      setLearningSubTab('dashboard');
      setActiveTab('learning');
    } catch (error) {
      console.error("Generation failed:", error);
      alert("Failed to generate learning content. Please check your API key.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleStartSession = () => {
    if (!showSetup || !currentMaterial) return;
    const total = showSetup === 'flashcards' ? currentMaterial.flashcards.length : currentMaterial.mcqs.length;
    const size = parseInt(sessionSizeInput);
    
    if (!sessionSizeInput || isNaN(size) || size <= 0 || size > total) return;
    
    const indices = Array.from({ length: total }, (_, i) => i).slice(0, size);
    setSessionIndices(indices);
    setLearningSubTab(showSetup);
    setShowSetup(null);
    if (showSetup === 'flashcards') setCurrentFlashcardIndex(0);
    else setCurrentMcqIndex(0);
  };

  const filteredArchive = archive.filter(item => 
    item.caseTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.topic.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (item.patientName && item.patientName.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center">
            <div className="bg-indigo-600 p-2 rounded-lg">
              <GraduationCap className="text-white w-6 h-6" />
            </div>
          </div>
          <nav className="flex gap-1">
            <button 
              onClick={() => setActiveTab('create')}
              className={cn(
                "px-4 py-2 rounded-md text-sm font-medium transition-colors",
                activeTab === 'create' ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100"
              )}
            >
              Create Learning Plan
            </button>
            <button 
              onClick={() => setActiveTab('learning')}
              disabled={!currentMaterial}
              className={cn(
                "px-4 py-2 rounded-md text-sm font-medium transition-colors disabled:opacity-50",
                activeTab === 'learning' ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100"
              )}
            >
              Learning Plan
            </button>
            <button 
              onClick={() => setActiveTab('archive')}
              className={cn(
                "px-4 py-2 rounded-md text-sm font-medium transition-colors",
                activeTab === 'archive' ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100"
              )}
            >
              Archive
            </button>
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <AnimatePresence mode="wait">
          {activeTab === 'create' && (
            <motion.div 
              key="create"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="max-w-4xl mx-auto space-y-6"
            >
              <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between mb-8">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900">Create Learning Plan</h2>
                    <p className="text-slate-500 mt-1">Transform evaluation feedback into personalized study materials.</p>
                  </div>

                </div>

                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                      <User className="w-4 h-4 text-indigo-500" /> Patient Name *
                    </label>
                    <input 
                      type="text"
                      value={input.patientName}
                      onChange={(e) => setInput({...input, patientName: e.target.value})}
                      placeholder="e.g. John Doe, Patient A"
                      className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                      <Activity className="w-4 h-4 text-indigo-500" /> Specialty *
                    </label>
                    <input 
                      type="text"
                      value={input.specialty}
                      onChange={(e) => setInput({...input, specialty: e.target.value})}
                      placeholder="e.g. Cardiology, Psychiatry, Internal Medicine"
                      className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                      <ClipboardCheck className="w-4 h-4 text-indigo-500" /> Evaluation Text *
                    </label>
                    <textarea 
                      value={input.evaluationText}
                      onChange={(e) => setInput({...input, evaluationText: e.target.value})}
                      placeholder="Paste the evaluation feedback here. This will be used to identify performance gaps."
                      className="w-full h-48 px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-green-500" /> Correct Diagnosis *
                    </label>
                    <textarea 
                      value={input.correctDiagnosis}
                      onChange={(e) => setInput({...input, correctDiagnosis: e.target.value})}
                      placeholder="Enter the correct diagnosis and any relevant disease knowledge (differentials, treatment, etc.)."
                      className="w-full h-32 px-4 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none"
                    />
                  </div>
                </div>

                <button 
                  onClick={handleGenerate}
                  disabled={isGenerating}
                  className="w-full mt-10 bg-emerald-600 text-white py-4 rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 flex items-center justify-center gap-3 disabled:opacity-50"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-6 h-6 animate-spin" />
                      Generating Personalized Materials...
                    </>
                  ) : (
                    <>
                      <Brain className="w-6 h-6" />
                      Generate Study Materials
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === 'learning' && currentMaterial && (
            <motion.div 
              key="learning"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-8"
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-lg text-[10px] font-bold uppercase tracking-wider border border-emerald-100">
                      {currentMaterial.specialty}
                    </span>
                    <span className="text-slate-300 text-xs">•</span>
                    <span className="text-slate-400 text-[10px] font-bold uppercase tracking-widest leading-none">{currentMaterial.topic}</span>
                  </div>
                  <h2 className="text-3xl font-bold text-slate-900 leading-tight mb-2">
                    {currentMaterial.diagnosisShortName || currentMaterial.caseTitle}
                  </h2>
                  <div className="flex items-center gap-2 text-slate-500">
                    <User className="w-4 h-4 text-emerald-600" />
                    <span className="text-sm font-bold text-slate-600">{currentMaterial.patientName}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {learningSubTab !== 'dashboard' && (
                    <button 
                      onClick={() => setLearningSubTab('dashboard')}
                      className="flex items-center gap-2 px-6 py-3 bg-slate-100 text-slate-700 rounded-xl text-sm font-bold hover:bg-slate-200 transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" /> Back to Dashboard
                    </button>
                  )}
                  <div className="flex items-center gap-2 px-6 py-3 bg-emerald-50 border border-emerald-100 rounded-xl text-sm font-bold text-emerald-700 shadow-sm">
                    <CheckCircle2 className="w-4 h-4" /> Automatically Saved
                  </div>
                </div>
              </div>

              <div className="min-h-[500px] pt-4 relative">
                {showSetup && (
                  <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-50/80 backdrop-blur-sm rounded-2xl">
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-white p-8 rounded-2xl border border-slate-200 shadow-xl max-w-md w-full"
                    >
                      <h3 className="text-xl font-bold text-slate-900 mb-2">
                        {showSetup === 'flashcards' ? 'Flashcard Session' : 'MCQ Session'}
                      </h3>
                      <p className="text-slate-500 text-sm mb-6">
                        Available for this case: <span className="font-bold text-slate-900">{showSetup === 'flashcards' ? currentMaterial.flashcards.length : currentMaterial.mcqs.length}</span>
                      </p>
                      
                      {((showSetup === 'flashcards' && currentMaterial.flashcards.length < 30) || (showSetup === 'mcqs' && currentMaterial.mcqs.length < 15)) && (
                        <div className="mb-6 p-3 bg-slate-50 border border-slate-100 rounded-xl flex items-start gap-2.5">
                          <AlertCircle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                            Fewer items were generated than usual because the source case material was clinically limited.
                          </p>
                        </div>
                      )}
                      
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                            Enter how many {showSetup} you want for this session
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              value={sessionSizeInput}
                              onChange={(e) => setSessionSizeInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  handleStartSession();
                                }
                              }}
                              placeholder="e.g. 10"
                              className="flex-1 px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent font-bold"
                            />
                            <button 
                              onClick={() => setSessionSizeInput((showSetup === 'flashcards' ? currentMaterial.flashcards.length : currentMaterial.mcqs.length).toString())}
                              className="px-4 py-2 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors border border-emerald-100"
                            >
                              Use all available
                            </button>
                          </div>
                          {parseInt(sessionSizeInput) > (showSetup === 'flashcards' ? currentMaterial.flashcards.length : currentMaterial.mcqs.length) && (
                            <p className="text-xs text-red-500 font-bold">
                              Only {showSetup === 'flashcards' ? currentMaterial.flashcards.length : currentMaterial.mcqs.length} {showSetup} are currently available.
                            </p>
                          )}
                        </div>
                        
                        <div className="flex gap-3 pt-4">
                          <button 
                            onClick={() => setShowSetup(null)}
                            className="flex-1 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50 rounded-xl transition-colors"
                          >
                            Cancel
                          </button>
                          <button 
                            disabled={!sessionSizeInput || parseInt(sessionSizeInput) <= 0 || parseInt(sessionSizeInput) > (showSetup === 'flashcards' ? currentMaterial.flashcards.length : currentMaterial.mcqs.length)}
                            onClick={handleStartSession}
                            className="flex-1 py-3 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50"
                          >
                            Start Session
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  </div>
                )}

                {learningSubTab === 'dashboard' && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <StudyModeCard 
                      title="Flashcards"
                      description="Master key concepts and case details through active recall."
                      lastSession={progress[currentMaterial.id]?.flashcards?.lastSessionCount}
                      resumeAvailable={(progress[currentMaterial.id]?.flashcards?.viewedIndices?.length || 0) > 0}
                      icon={<Brain className="w-6 h-6 text-emerald-600" />}
                      onStart={() => {
                        setSessionSizeInput('');
                        setShowSetup('flashcards');
                      }}
                    />
                    <StudyModeCard 
                      title="MCQs"
                      description="Test your knowledge with specialty-aligned board-style questions."
                      lastSession={progress[currentMaterial.id]?.mcqs?.lastSessionCount}
                      accuracy={progress[currentMaterial.id]?.mcqs?.lastAccuracy}
                      resumeAvailable={(progress[currentMaterial.id]?.mcqs?.answeredIndices?.length || 0) > 0}
                      icon={<ClipboardCheck className="w-6 h-6 text-emerald-600" />}
                      onStart={() => {
                        setSessionSizeInput('');
                        setShowSetup('mcqs');
                      }}
                    />
                    <StudyModeCard 
                      title="Case-Based Skills Practice"
                      description="Apply your skills to clinical tasks and scenarios."
                      icon={<GraduationCap className="w-6 h-6 text-emerald-600" />}
                      onStart={() => setLearningSubTab('coaching')}
                    />
                  </div>
                )}

                {learningSubTab === 'flashcards' && (
                  <div className="max-w-xl mx-auto space-y-6 -mt-4">
                    <div className="relative h-72">
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={sessionIndices[currentFlashcardIndex]}
                          initial={{ opacity: 0, scale: 0.98 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.98 }}
                          className="relative h-full"
                        >
                          <FlashcardComponent 
                            card={currentMaterial.flashcards[sessionIndices[currentFlashcardIndex]]} 
                            isMarkedForReview={progress[currentMaterial.id]?.flashcards?.reviewIndices?.includes(sessionIndices[currentFlashcardIndex])}
                            onToggleReview={() => {
                              const current = progress[currentMaterial.id]?.flashcards?.reviewIndices || [];
                              const idx = sessionIndices[currentFlashcardIndex];
                              const next = current.includes(idx) ? current.filter(i => i !== idx) : [...current, idx];
                              updateProgress(currentMaterial.id, 'flashcards', { reviewIndices: next });
                            }}
                          />
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    <div className="flex items-center justify-between px-4">
                      <button
                        onClick={() => setCurrentFlashcardIndex(prev => Math.max(0, prev - 1))}
                        disabled={currentFlashcardIndex === 0}
                        className="p-2 rounded-full hover:bg-slate-100 disabled:opacity-30 transition-colors"
                      >
                        <ChevronLeft className="w-6 h-6 text-slate-400" />
                      </button>
                      
                      <div className="flex flex-col items-center">
                        <div className="text-sm font-bold text-slate-900">
                          {currentFlashcardIndex + 1} / {sessionIndices.length}
                        </div>
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">
                          Session Progress
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          const idx = sessionIndices[currentFlashcardIndex];
                          const viewed = progress[currentMaterial.id]?.flashcards?.viewedIndices || [];
                          if (!viewed.includes(idx)) {
                            updateProgress(currentMaterial.id, 'flashcards', { 
                              viewedIndices: [...viewed, idx],
                              lastSessionCount: (progress[currentMaterial.id]?.flashcards?.lastSessionCount || 0) + 1
                            });
                          }
                          setCurrentFlashcardIndex(prev => Math.min(sessionIndices.length - 1, prev + 1));
                        }}
                        disabled={currentFlashcardIndex === sessionIndices.length - 1}
                        className="p-2 rounded-full hover:bg-slate-100 disabled:opacity-30 transition-colors"
                      >
                        <ChevronRight className="w-6 h-6 text-slate-400" />
                      </button>
                    </div>
                  </div>
                )}

                {learningSubTab === 'mcqs' && (
                  <div className="max-w-2xl mx-auto space-y-6 -mt-4">
                    {currentMcqIndex < sessionIndices.length ? (
                      <>
                        <div className="flex items-center justify-between mb-2">
                          <div className="space-y-0.5">
                            <h3 className="text-base font-bold text-slate-900">MCQ Practice</h3>
                            <div className="flex gap-4 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                              <span className="text-emerald-600">Correct: {Object.values(progress[currentMaterial.id]?.mcqs?.results || {}).filter(r => r.isCorrect).length}</span>
                              <span className="text-red-500">Incorrect: {Object.values(progress[currentMaterial.id]?.mcqs?.results || {}).filter(r => !r.isCorrect).length}</span>
                            </div>
                          </div>
                          <div className="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                            {currentMcqIndex + 1} / {sessionIndices.length}
                          </div>
                        </div>

                        <AnimatePresence mode="wait">
                          <motion.div
                            key={sessionIndices[currentMcqIndex]}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                          >
                            <MCQComponent 
                              mcq={currentMaterial.mcqs[sessionIndices[currentMcqIndex]]} 
                              savedResult={progress[currentMaterial.id]?.mcqs?.results?.[sessionIndices[currentMcqIndex]]}
                              onAnswer={(selected, isCorrect) => {
                                const answered = progress[currentMaterial.id]?.mcqs?.answeredIndices || [];
                                const idx = sessionIndices[currentMcqIndex];
                                const results = { ...progress[currentMaterial.id]?.mcqs?.results, [idx]: { selected, isCorrect } };
                                const correctCount = Object.values(results).filter(r => r.isCorrect).length;
                                const accuracy = Math.round((correctCount / Object.keys(results).length) * 100);
                                
                                updateProgress(currentMaterial.id, 'mcqs', {
                                  answeredIndices: answered.includes(idx) ? answered : [...answered, idx],
                                  results,
                                  lastSessionCount: (progress[currentMaterial.id]?.mcqs?.lastSessionCount || 0) + 1,
                                  lastAccuracy: accuracy
                                });
                              }}
                            />
                          </motion.div>
                        </AnimatePresence>

                        <div className="flex items-center justify-between pt-4">
                          <button
                            onClick={() => setCurrentMcqIndex(prev => Math.max(0, prev - 1))}
                            disabled={currentMcqIndex === 0}
                            className="flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-30"
                          >
                            <ChevronLeft className="w-4 h-4" /> Previous
                          </button>
                          
                          <button
                            onClick={() => setCurrentMcqIndex(prev => prev + 1)}
                            className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100"
                          >
                            {currentMcqIndex === sessionIndices.length - 1 ? 'Finish Session' : 'Next Question'} <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="bg-white border border-slate-200 rounded-2xl p-10 text-center shadow-sm"
                      >
                        <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-6">
                          <CheckCircle2 className="w-8 h-8" />
                        </div>
                        <h3 className="text-xl font-bold text-slate-900 mb-1">Session Complete!</h3>
                        <p className="text-slate-500 text-sm mb-8">Great job finishing your MCQ session.</p>
                        
                        <div className="grid grid-cols-3 gap-4 mb-8">
                          <div className="p-4 bg-slate-50 rounded-xl">
                            <div className="text-xl font-bold text-slate-900">{sessionIndices.length}</div>
                            <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Questions</div>
                          </div>
                          <div className="p-4 bg-emerald-50 rounded-xl">
                            <div className="text-xl font-bold text-emerald-600">
                              {sessionIndices.filter(idx => progress[currentMaterial.id]?.mcqs?.results?.[idx]?.isCorrect).length}
                            </div>
                            <div className="text-[9px] font-bold text-emerald-600 uppercase tracking-widest">Correct</div>
                          </div>
                          <div className="p-4 bg-emerald-600 text-white rounded-xl">
                            <div className="text-xl font-bold">
                              {Math.round((sessionIndices.filter(idx => progress[currentMaterial.id]?.mcqs?.results?.[idx]?.isCorrect).length / sessionIndices.length) * 100)}%
                            </div>
                            <div className="text-[9px] font-bold opacity-80 uppercase tracking-widest">Score</div>
                          </div>
                        </div>
                        
                        <button 
                          onClick={() => setLearningSubTab('dashboard')}
                          className="px-8 py-3 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100"
                        >
                          Back to Dashboard
                        </button>
                      </motion.div>
                    )}
                  </div>
                )}

                {learningSubTab === 'coaching' && (
                  <div className="max-w-4xl mx-auto space-y-8">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-bold text-slate-900">Clinical Skills Practice</h3>
                      <div className="text-sm font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                        {currentTaskIndex + 1} / {currentMaterial.skillsPracticeTasks.length}
                      </div>
                    </div>

                    <AnimatePresence mode="wait">
                      <motion.div
                        key={currentTaskIndex}
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                      >
                        <SkillsPracticeComponent 
                          task={currentMaterial.skillsPracticeTasks[currentTaskIndex]} 
                          savedResult={progress[currentMaterial.id]?.coaching?.results?.[currentTaskIndex]}
                          onAnswer={(response, feedback) => {
                            const completed = progress[currentMaterial.id]?.coaching?.completedIndices || [];
                            const results = { ...progress[currentMaterial.id]?.coaching?.results, [currentTaskIndex]: { response, feedback } };
                            
                            updateProgress(currentMaterial.id, 'coaching', {
                              completedIndices: completed.includes(currentTaskIndex) ? completed : [...completed, currentTaskIndex],
                              results
                            });
                          }}
                        />
                      </motion.div>
                    </AnimatePresence>

                    <div className="flex items-center justify-between pt-8">
                      <button
                        onClick={() => setCurrentTaskIndex(prev => Math.max(0, prev - 1))}
                        disabled={currentTaskIndex === 0}
                        className="flex items-center gap-2 px-6 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50 transition-colors disabled:opacity-30"
                      >
                        <ChevronLeft className="w-4 h-4" /> Previous
                      </button>
                      
                      <button
                        onClick={() => setCurrentTaskIndex(prev => Math.min(currentMaterial.skillsPracticeTasks.length - 1, prev + 1))}
                        disabled={currentTaskIndex === currentMaterial.skillsPracticeTasks.length - 1}
                        className="flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white rounded-xl text-sm font-bold hover:bg-indigo-700 transition-colors disabled:opacity-30 shadow-md shadow-indigo-100"
                      >
                        Next Task <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'archive' && (
            <motion.div 
              key="archive"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-8"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <h2 className="text-2xl font-bold">Your Archive</h2>
                </div>
                <div className="relative w-full md:w-80">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input 
                    type="text"
                    placeholder="Search cases or topics..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                </div>
              </div>

              {filteredArchive.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-16 text-center">
                  <History className="w-16 h-16 text-slate-200 mx-auto mb-4" />
                  <p className="text-slate-500 text-lg">Your archive is empty.</p>
                  <button 
                    onClick={() => setActiveTab('create')}
                    className="mt-4 text-indigo-600 font-bold hover:underline"
                  >
                    Create your first learning plan
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredArchive.map((item) => (
                    <div key={item.id} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition-all group">
                      <div className="flex justify-between items-start mb-4">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider w-fit">
                              {item.specialty}
                            </span>
                            <span className="text-slate-400 text-[10px] font-medium uppercase tracking-widest">
                              {item.topic}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-1 text-slate-500">
                            <User className="w-3 h-3" />
                            <span className="text-xs font-bold">{item.patientName || 'Unknown Patient'}</span>
                          </div>
                        </div>
                        <button 
                          onClick={() => removeFromArchive(item.id)}
                          className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <h3 className="font-bold text-lg mb-2 line-clamp-2 leading-tight">
                        {item.diagnosisShortName || item.caseTitle}
                      </h3>
                      
                      {/* Progress Bar */}
                      <div className="mb-4 space-y-1.5">
                        <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest">
                          <span className="text-slate-400">Overall Progress</span>
                          <span className="text-indigo-600">
                            {Math.round((
                              ((progress[item.id]?.flashcards?.viewedIndices?.length || 0) + 
                               (progress[item.id]?.mcqs?.answeredIndices?.length || 0) + 
                               (progress[item.id]?.coaching?.completedIndices?.length || 0)) / 
                              (item.flashcards.length + item.mcqs.length + item.skillsPracticeTasks.length)
                            ) * 100)}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                          <motion.div 
                            initial={{ width: 0 }}
                            animate={{ width: `${((progress[item.id]?.flashcards?.viewedIndices?.length || 0) + (progress[item.id]?.mcqs?.answeredIndices?.length || 0) + (progress[item.id]?.coaching?.completedIndices?.length || 0)) / (item.flashcards.length + item.mcqs.length + item.skillsPracticeTasks.length) * 100}%` }}
                            className="h-full bg-indigo-500 rounded-full"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-xs text-slate-500 mb-6">
                        <div className="flex items-center gap-1">
                          <Brain className="w-3 h-3" /> {item.flashcards.length}
                        </div>
                        <div className="flex items-center gap-1">
                          <ClipboardCheck className="w-3 h-3" /> {item.mcqs.length}
                        </div>
                        <div className="flex items-center gap-1">
                          <Target className="w-3 h-3" /> {item.skillsPracticeTasks.length}
                        </div>
                        <div className="ml-auto text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                          {progress[item.id]?.lastOpened ? `Opened ${new Date(progress[item.id]!.lastOpened!).toLocaleDateString()}` : `Created ${new Date(item.timestamp).toLocaleDateString()}`}
                        </div>
                      </div>
                      <button 
                        onClick={() => {
                          setCurrentMaterial(item);
                          setCurrentFlashcardIndex(0);
                          setCurrentMcqIndex(0);
                          setCurrentTaskIndex(0);
                          updateProgress(item.id, 'lastOpened', Date.now());
                          setLearningSubTab('dashboard');
                          setActiveTab('learning');
                        }}
                        className="w-full py-3 bg-slate-50 text-slate-700 rounded-xl text-sm font-bold hover:bg-indigo-600 hover:text-white transition-all flex items-center justify-center gap-2"
                      >
                        Open Plan <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

function StudyModeCard({ title, description, lastSession, accuracy, resumeAvailable, icon, onStart }: { 
  title: string, 
  description: string, 
  lastSession?: number, 
  accuracy?: number,
  resumeAvailable?: boolean,
  icon: React.ReactNode, 
  onStart: () => void 
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm hover:shadow-md transition-all flex flex-col h-full group">
      <div className="w-12 h-12 rounded-xl bg-slate-50 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
        {icon}
      </div>
      <h3 className="text-lg font-bold text-slate-900 mb-1">{title}</h3>
      <p className="text-slate-500 text-xs leading-relaxed mb-6 flex-1">{description}</p>
      
      <div className="space-y-4">
        {lastSession !== undefined && (
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-slate-400 border-t border-slate-50 pt-4">
            <div className="flex flex-col gap-1">
              <span>Last Session: {lastSession} items</span>
              {accuracy !== undefined && <span className="text-emerald-600">Accuracy: {accuracy}%</span>}
            </div>
            {resumeAvailable && <span className="text-emerald-600">Resume Available</span>}
          </div>
        )}
        
        <button 
          onClick={onStart}
          className="w-full py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-100 flex items-center justify-center gap-2"
        >
          {resumeAvailable ? 'Resume' : 'Start'} <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

function FlashcardComponent({ card, isMarkedForReview, onToggleReview }: { 
  card: Flashcard, 
  isMarkedForReview?: boolean,
  onToggleReview: () => void
}) {
  const [isFlipped, setIsFlipped] = useState(false);

  useEffect(() => {
    const handleFlip = () => setIsFlipped(prev => !prev);
    window.addEventListener('flip-flashcard', handleFlip);
    return () => window.removeEventListener('flip-flashcard', handleFlip);
  }, []);

  return (
    <div className="h-full flex flex-col gap-3">
      <div 
        className="perspective-1000 flex-1 cursor-pointer"
        onClick={() => setIsFlipped(!isFlipped)}
      >
        <motion.div 
          className="relative w-full h-full transition-all duration-500 preserve-3d"
          animate={{ rotateY: isFlipped ? 180 : 0 }}
        >
          {/* Front */}
          <div className="absolute inset-0 backface-hidden bg-white border border-slate-200 rounded-2xl p-6 flex flex-col shadow-sm">
            <div className="flex justify-between items-start mb-2">
              <span className={cn(
                "text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded w-fit",
                card.category === 'safety' ? "bg-red-100 text-red-700" : 
                card.category === 'reasoning' ? "bg-purple-100 text-purple-700" :
                card.category === 'completeness' ? "bg-blue-100 text-blue-700" :
                card.category === 'management' ? "bg-green-100 text-green-700" :
                card.category === 'differential' ? "bg-amber-100 text-amber-700" :
                "bg-slate-100 text-slate-700"
              )}>
                {card.category}
              </span>
              <Brain className="w-4 h-4 text-slate-200" />
            </div>
            <div className="flex-1 flex items-center justify-center text-center px-4">
              <p className="font-bold text-slate-900 text-lg leading-tight">{card.question}</p>
            </div>
            <p className="text-[9px] text-slate-400 text-center mt-2 uppercase tracking-widest font-bold">Space / Tap to flip</p>
          </div>

          {/* Back */}
          <div className="absolute inset-0 backface-hidden bg-slate-900 text-white border border-slate-800 rounded-2xl p-6 flex flex-col shadow-lg rotate-y-180">
            <div className="flex justify-between items-start mb-2">
              <span className="text-[9px] font-bold uppercase tracking-widest bg-slate-800 px-2 py-1 rounded">
                Answer
              </span>
            </div>
            <div className="flex-1 flex items-center justify-center text-center overflow-y-auto pr-2 custom-scrollbar px-4">
              <p className="text-base font-medium leading-relaxed">{card.answer}</p>
            </div>
            <p className="text-[9px] text-slate-400 text-center mt-2 uppercase tracking-widest font-bold">Space / Tap to flip back</p>
          </div>
        </motion.div>
      </div>
      
      <button 
        onClick={(e) => {
          e.stopPropagation();
          onToggleReview();
        }}
        className={cn(
          "w-full py-2 rounded-lg text-[9px] font-bold uppercase tracking-widest transition-all border",
          isMarkedForReview 
            ? "bg-amber-50 text-amber-600 border-amber-200" 
            : "bg-white text-slate-400 border-slate-100 hover:border-slate-200"
        )}
      >
        {isMarkedForReview ? '★ Marked for Review' : '☆ Mark for Review'}
      </button>
    </div>
  );
}

function MCQComponent({ mcq, savedResult, onAnswer }: { 
  mcq: MCQ, 
  savedResult?: { selected: number, isCorrect: boolean },
  onAnswer: (selected: number, isCorrect: boolean) => void
}) {
  const [selectedOption, setSelectedOption] = useState<number | null>(savedResult?.selected ?? null);
  const [focusedOption, setFocusedOption] = useState(0);
  const showExplanation = selectedOption !== null;

  const handleSelect = (i: number) => {
    if (showExplanation) return;
    setSelectedOption(i);
    onAnswer(i, i === mcq.correctAnswerIndex);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showExplanation) return;
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedOption(prev => (prev + 1) % mcq.options.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedOption(prev => (prev - 1 + mcq.options.length) % mcq.options.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleSelect(focusedOption);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [focusedOption, showExplanation, mcq.options.length]);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 bg-slate-100 text-slate-600 rounded">
          {mcq.category}
        </span>
      </div>
      <h3 className="font-bold text-lg text-slate-900 mb-5 leading-tight">{mcq.question}</h3>
      <div className="space-y-2">
        {mcq.options.map((option, i) => (
          <button
            key={i}
            disabled={showExplanation}
            onClick={() => handleSelect(i)}
            onMouseEnter={() => setFocusedOption(i)}
            className={cn(
              "w-full text-left p-4 rounded-xl border-2 transition-all flex items-center justify-between group",
              selectedOption === i 
                ? (showExplanation 
                    ? (i === mcq.correctAnswerIndex ? "bg-emerald-50 border-emerald-500 text-emerald-700" : "bg-red-50 border-red-500 text-red-700")
                    : "bg-emerald-50 border-emerald-500 text-emerald-700")
                : (showExplanation && i === mcq.correctAnswerIndex 
                    ? "bg-emerald-50 border-emerald-500 text-emerald-700" 
                    : (focusedOption === i && !showExplanation ? "bg-slate-50 border-emerald-200" : "bg-white border-slate-100 hover:border-slate-200"))
            )}
          >
            <span className="text-sm font-medium">{option}</span>
            {showExplanation && i === mcq.correctAnswerIndex && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
            {showExplanation && selectedOption === i && i !== mcq.correctAnswerIndex && <XCircle className="w-4 h-4 text-red-500" />}
          </button>
        ))}
      </div>

      {showExplanation && (
        <motion.div 
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-5 p-5 bg-slate-50 border border-slate-200 rounded-xl"
        >
          <h4 className="font-bold text-xs mb-2 flex items-center gap-2 text-slate-900">
            <Lightbulb className="w-3 h-3 text-amber-500" /> Explanation
          </h4>
          <p className="text-xs text-slate-600 leading-relaxed font-medium whitespace-pre-wrap">{mcq.explanation}</p>
        </motion.div>
      )}
    </div>
  );
}

function SkillsPracticeComponent({ task, savedResult, onAnswer }: { 
  task: SkillsPracticeTask,
  savedResult?: { response: string, feedback: SkillsPracticeFeedback },
  onAnswer: (response: string, feedback: SkillsPracticeFeedback) => void
}) {
  const [isSubmitted, setIsSubmitted] = useState(!!savedResult);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [studentResponse, setStudentResponse] = useState(savedResult?.response || '');
  const [feedback, setFeedback] = useState<SkillsPracticeFeedback | null>(savedResult?.feedback || null);
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const baseTextRef = React.useRef(studentResponse);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  const SpeechRecognition = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
  const isSupported = !!SpeechRecognition;

  useEffect(() => {
    if (!isSupported) {
      setError("Speech recognition is not supported in this browser.");
      return;
    }

    if (isRecording && SpeechRecognition) {
      // Capture the current response as the base for this recording session
      baseTextRef.current = studentResponse;
      
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event: any) => {
        let sessionFinal = '';
        let sessionInterim = '';

        for (let i = 0; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            sessionFinal += transcript;
          } else {
            sessionInterim += transcript;
          }
        }
        
        const base = baseTextRef.current.trim();
        const final = sessionFinal.trim();
        const interim = sessionInterim.trim();
        
        let full = base;
        if (final) full += (full ? ' ' : '') + final;
        if (interim) full += (full ? ' ' : '') + interim;
        
        setStudentResponse(full);
        setError(null);
      };

      recognition.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        if (event.error === 'not-allowed') {
          setError("Microphone access is blocked. Please allow microphone permission to answer by voice.");
        } else if (event.error === 'no-speech') {
          setError("No speech detected. Please try again.");
        } else {
          setError(`Error: ${event.error}`);
        }
        setIsRecording(false);
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognition.start();
      return () => recognition.stop();
    }
  }, [isRecording, isSupported, SpeechRecognition]);

  const handleSubmit = async () => {
    if (!studentResponse.trim()) return;
    setIsEvaluating(true);
    try {
      const result = await evaluateSkillsPracticeResponse(task, studentResponse);
      setFeedback(result);
      setIsSubmitted(true);
      onAnswer(studentResponse, result);
    } catch (error) {
      console.error("Evaluation failed:", error);
      alert("Failed to evaluate response. Please try again.");
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      if (isRecording) {
        e.preventDefault();
        setIsRecording(false);
      } else if (!isSubmitted && !isEvaluating && studentResponse.trim()) {
        e.preventDefault();
        handleSubmit();
      }
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div className="space-y-6">
          {/* Scenario & Task */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Clinical Scenario</h4>
            </div>
            <p className="text-slate-900 font-medium leading-snug">{task.scenario}</p>
            <p className="text-lg font-bold text-slate-900 leading-tight pt-1">{task.studentTask}</p>
          </div>

          {/* Unified Speech Bar */}
          <div className="space-y-3">
            <div className="relative flex items-center">
              <div className={cn(
                "flex-1 bg-white border-2 rounded-2xl transition-all duration-300 flex items-center overflow-hidden",
                isRecording ? "border-emerald-500 ring-4 ring-emerald-50 shadow-lg" : "border-slate-100 focus-within:border-emerald-500",
                isSubmitted && "opacity-60 pointer-events-none"
              )}>
                <textarea 
                  ref={textareaRef}
                  value={studentResponse}
                  onChange={(e) => setStudentResponse(e.target.value)}
                  onKeyDown={handleKeyDown}
                  readOnly={isRecording}
                  disabled={isSubmitted || isEvaluating}
                  className="flex-1 bg-transparent border-none focus:ring-0 p-4 text-sm font-medium resize-none min-h-[60px] max-h-[120px]"
                  placeholder={!isSupported ? "Type your answer (Voice transcription unavailable in this browser)..." : (isRecording ? "Listening..." : "Tap the microphone to speak or type your answer...")}
                />
                
                <div className="pr-3 flex items-center gap-2">
                  {studentResponse && !isRecording && !isSubmitted && (
                    <button 
                      onClick={() => setStudentResponse('')}
                      className="p-2 text-slate-300 hover:text-slate-500 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  
                  <button 
                    onClick={() => {
                      const nextState = !isRecording;
                      setIsRecording(nextState);
                      if (nextState) {
                        setTimeout(() => textareaRef.current?.focus(), 100);
                      }
                    }}
                    disabled={isSubmitted || isEvaluating || !isSupported}
                    title={!isSupported ? "Voice transcription is not supported in this browser" : ""}
                    className={cn(
                      "relative w-12 h-12 rounded-full flex items-center justify-center transition-all duration-300 shadow-md",
                      !isSupported ? "bg-slate-100 text-slate-300 cursor-not-allowed" : (isRecording ? "bg-red-500 text-white scale-110" : "bg-emerald-600 text-white hover:bg-emerald-700")
                    )}
                  >
                    {isRecording && (
                      <motion.div 
                        initial={{ scale: 0.8, opacity: 0.5 }}
                        animate={{ scale: 1.5, opacity: 0 }}
                        transition={{ repeat: Infinity, duration: 1.5, ease: "easeOut" }}
                        className="absolute inset-0 bg-red-500 rounded-full"
                      />
                    )}
                    {isRecording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Error Message */}
            <AnimatePresence>
              {error && (
                <motion.p 
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="text-[10px] font-bold text-red-500 uppercase tracking-widest text-center"
                >
                  {error}
                </motion.p>
              )}
            </AnimatePresence>

            {!isSubmitted && (
              <button 
                onClick={handleSubmit}
                disabled={!studentResponse.trim() || isEvaluating || isRecording}
                className="w-full py-4 bg-slate-900 text-white rounded-2xl font-bold hover:bg-slate-800 transition-all shadow-xl shadow-slate-200 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isEvaluating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Evaluating...
                  </>
                ) : (
                  <>Submit Answer</>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Feedback Panel */}
      <AnimatePresence>
        {isSubmitted && feedback && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
              <div className={cn(
                "p-4 flex items-center justify-between border-b",
                feedback.rating === 'Excellent' ? "bg-emerald-50 border-emerald-100" :
                feedback.rating === 'Good' ? "bg-blue-50 border-blue-100" :
                "bg-amber-50 border-amber-100"
              )}>
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "p-2 rounded-lg",
                    feedback.rating === 'Excellent' ? "bg-emerald-600 text-white" :
                    feedback.rating === 'Good' ? "bg-blue-600 text-white" :
                    "bg-amber-500 text-white"
                  )}>
                    <Star className="w-4 h-4 fill-current" />
                  </div>
                  <div>
                    <h5 className="text-sm font-bold text-slate-900">{feedback.rating}</h5>
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Overall Rating</p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-black text-slate-900">{feedback.score}<span className="text-xs text-slate-400">/10</span></div>
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Clinical Score</p>
                </div>
              </div>

              <div className="p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <h6 className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest flex items-center gap-1.5">
                      <CheckCircle2 className="w-3 h-3" /> Strengths
                    </h6>
                    <p className="text-xs text-slate-600 leading-relaxed font-medium">{feedback.strengths}</p>
                  </div>
                  <div className="space-y-2">
                    <h6 className="text-[10px] font-bold text-amber-600 uppercase tracking-widest flex items-center gap-1.5">
                      <AlertCircle className="w-3 h-3" /> Missing Elements
                    </h6>
                    <p className="text-xs text-slate-600 leading-relaxed font-medium">{feedback.missingElements}</p>
                  </div>
                </div>

                <div className="pt-6 border-t border-slate-100">
                  <h6 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Suggested Strong Answer</h6>
                  <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl">
                    <p className="text-sm font-bold text-slate-900 leading-relaxed italic">"{feedback.suggestedAnswer}"</p>
                  </div>
                </div>

                <div className="pt-4">
                  <h6 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Clinical Rationale</h6>
                  <p className="text-xs text-slate-500 leading-relaxed font-medium">{feedback.clinicalRationale}</p>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}


