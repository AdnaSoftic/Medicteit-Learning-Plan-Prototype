# Programmer Handoff Notes

## Purpose
This prototype is intended to become a post-evaluation learning module inside Medicteit.

## Final integration goal
After a user completes a case and sees the evaluation, a CTA should appear, for example:
- Learn from this case
- Start learning plan
- Review weak points

Recommended CTA: **Learn from this case**

## Intended production flow
1. User completes a virtual patient case
2. Medicteit generates and displays the evaluation
3. User clicks the CTA
4. This module opens directly on the dashboard
5. Data is passed automatically from Medicteit

## Data expected from Medicteit
- `studentId`
- `caseId` or `conversationId`
- `patientName`
- `specialty`
- `evaluationText`
- `correctDiagnosis`

## Important prototype note
The current manual input screen is only for simulation/testing and should be bypassed in production.

## Archive and save logic
Current prototype uses localStorage and frontend matching.

Production recommendation:
- save archive entries per `studentId + caseId`
- save progress per `studentId + caseId`
- replace localStorage with backend persistence

## UI sections included
- Flashcards
- MCQs
- Case-Based Skills Practice

## Naming rule
Use:
- diagnosis short name as the main title
- patient name as the secondary label

## Backend / security note
The Gemini key and generation logic should move server-side or into Medicteit backend orchestration for production.
