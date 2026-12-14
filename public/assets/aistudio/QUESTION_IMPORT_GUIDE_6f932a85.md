# Question Import Guide (CSV, JSON & PDF)

Administrators can import large batches of questions in **Admin Console → PDF / CSV / JSON Import**. Imported items are staged for review before publishing to `/questions` and `/questionSolutions`.

## Supported Formats

### 1. CSV Format
Required header columns (case-insensitive):
`questionNumber,questionType,questionText,options,correctAnswer,explanation,marks,difficulty,sourcePage`

- Use `|` to separate MCQ choices in `options` (or provide `optionA`, `optionB`, `optionC`, `optionD` columns).
- Example CSV row:
  ```csv
  1,single_choice_mcq,"What is the SI unit of electric flux?","N m^2 C^-1 | N m C^-1 | V m^-1 | C m^-2","N m^2 C^-1","Electric flux Phi = E * A has units (N/C)*m^2.",1,easy,1
  ```

### 2. JSON Format
Either a JSON array of objects or `{ "questions": [ ... ] }`:
```json
[
  {
    "questionNumber": "2",
    "questionType": "numerical",
    "questionText": "Calculate the molarity of a solution containing 5.85 g NaCl in 500 mL.",
    "answerOptions": [],
    "correctAnswer": "0.2",
    "explanation": "Moles = 5.85/58.5 = 0.1 mol; Volume = 0.5 L; M = 0.1/0.5 = 0.2 M.",
    "marks": 2,
    "difficulty": "medium",
    "sourcePage": 3
  }
]
```

### 3. Official PDF Papers
- Upload a CBSE sample paper, PYQ, or NCERT PDF.
- When Cloud Storage is enabled, the raw PDF is archived under `/imports/{adminUid}/{timestamp}_{filename}`.
- `/api/import/parse-document` invokes Gemini multimodal extraction to segment questions, detect marks/types, record `sourcePage`, and flag missing answer keys (`needsManualReview: true`).
- Administrators verify or supply the official `correctAnswer` in the staging list before clicking **Verify & Publish**.
