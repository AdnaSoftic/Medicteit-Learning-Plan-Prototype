# Medicteit Learning Plan Prototype

This repository contains a frontend prototype for a post-evaluation learning module intended to be integrated into Medicteit.

## What the prototype does
After a case evaluation, the module generates and displays:
- Flashcards
- MCQs
- Case-Based Skills Practice

It also includes:
- Autosave to archive
- Progress tracking in localStorage
- Search in archive by diagnosis, topic, and patient name
- Keyboard shortcuts for study flow
- Voice input in Clinical Skills Practice

## Current prototype inputs
The current prototype uses a manual input screen for:
- Patient Name
- Specialty
- Evaluation Text
- Correct Diagnosis

## Important: production integration flow
The manual input screen is **prototype-only**.
In final Medicteit integration, this module should open **after evaluation** and receive data automatically from Medicteit.

Recommended production payload:
- `studentId`
- `caseId` or `conversationId`
- `patientName`
- `specialty`
- `evaluationText`
- `correctDiagnosis`

## Intended final user flow
1. User completes a virtual patient case
2. Medicteit shows the evaluation
3. User clicks a CTA such as **Learn from this case**
4. This learning module opens directly on the dashboard
5. Flashcards, MCQs, and Case-Based Skills Practice are generated from evaluation + diagnosis

## Archive behavior
Current prototype archive is stored in `localStorage`.

Important production note:
- archive entries should be unique per **student + case**
- current prototype matching is only a temporary frontend fallback
- production deduplication should use `studentId + caseId`

## What is working in the prototype
- Learning Plan dashboard
- Archive/autosave behavior
- Search by patient name and case fields
- Flashcard stack navigation
- MCQ session flow
- Clinical Skills Practice with typed/voice response
- Keyboard shortcuts for study sessions

## What is still prototype-only
- Manual input screen
- localStorage persistence
- frontend Gemini integration
- no real Medicteit authentication or backend save layer

## Developer setup
### Prerequisites
- Node.js

### Run locally
1. Install dependencies
   ```bash
   npm install
   ```
2. Add your API key in `.env.local`
   ```env
   GEMINI_API_KEY=your_key_here
   ```
3. Start the app
   ```bash
   npm run dev
   ```

## Handoff note
See `HANDOFF_FOR_PROGRAMMER.md` for the production integration expectations.
