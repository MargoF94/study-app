# Study Log

A personal study app for exams and qualifications: practice questions, notes, highlights and
handwriting with Apple Pencil. It runs entirely in the browser and is hosted on GitHub Pages, like
Reading Log and Money Log. Your data stays on your devices and syncs to a private GitHub repo
(`study-data`).

## What it does

- **Exams**: a list of the exams you're studying for. Each exam has question sets (one per imported
  sheet or file) and topics (the "Domain" column).
- **Import**: CSV or Excel (.xlsx) files, choosing which sheets to bring in. Re-importing an updated
  file shows what's new, what changed (word by word) and what's missing before anything is saved.
  Questions keep their notes, highlights, handwriting and answers when they're updated.
- **Edit in the app**: question, options (add, remove, reorder), correct answer(s), explanation, topic
  and reference. Export back to CSV in the same layout.
- **Study mode**: choose sets, topics, which questions (all, new, wrong, flagged) and the order.
  Check your answer, see the explanation, flag questions, continue later on any device.
  In order, studying carries on from the question you were on in that selection (**Continue at
  question 58 of 300**), or choose **Start from question 1**; after **Finish** at the end it starts
  from the beginning again. Shuffled sessions always start fresh.
- **Your answers**: under each question, how many times you answered it and how often you were
  right. Turn on its switch to list each answer: when, right or wrong, and (once you've checked your
  answer, so it can't give the answer away) which options you chose. The switch is remembered on
  each device.
  Exam mode (timed, scored) comes later.
- **Notes**: a typed note per question, text highlights (select words in the question, an option or
  the explanation), and handwriting: over the question itself and on a memo pad below it.
- **Links**: add web pages, Google Docs/Sheets/Slides, PDFs or videos to a question or to the whole
  exam, each with a title. The kind is recognised from the address. The exam page lists them all.
  In Clean mode a question's links appear only after you check your answer.
  Sort the exam's own links into groups (**New group** on the Links card, or a group chosen when
  adding or editing a link). Tap a group's name to rename it; while renaming, it can be moved up or
  down, or deleted (its links stay, outside any group). **+** on a group adds a link straight into it.
- **Files**: attach screenshots, photos, PDFs or any other file (up to 20 MB each) to a question:
  **Add** (on iPad: Photos, the camera or Files), **Paste** a copied screenshot (on iPad: take a
  screenshot, then Done → Copy and Delete), or drop files on the page. Pictures show as thumbnails;
  tap one to see it full screen (tap to zoom in, swipe for the next). PDFs and text files open in a
  new tab; other files can be shared or saved. Big pictures are shrunk to 2560 pixels and saved as
  JPEG; iPhone/iPad HEIC photos become JPEG so every device can show them. Like links, files appear
  in Clean mode only after you check your answer.
- **Reading**: choose the font (Default, Roboto, Roboto Mono, Literata, Serif or Sans), the text size
  and the background: Kindle's White, Sepia, Green or Black, or the app's own light/dark colours
  (Settings → Reading, or **Aa** on the study screen on iPad and computer). Font and colours apply on
  every device; text size is set on each device. A question you have written on keeps the font and
  size it was written on, so the handwriting stays on its words.
- **Clean / Notes**: Clean hides every note, highlight and handwriting; Notes shows all of it.
- **PDFs** (on an exam's page): add PDFs such as the exam guide (on iPad from Files, iCloud Drive or
  Google Drive via Browse) and read them in the app, page by page. **Write** puts the Apple Pencil pen
  and highlighter on the pages; **Add a note** under a page types a note there. Notes are saved with
  your data and sync, the PDF itself isn't changed, and it opens again at the page you were on. A PDF
  attached to a question opens the same way (**Open with notes**). PDF.js shows the pages; Japanese
  PDFs work too.
- **Exam date**: set the date (and start time, if you know it) under Edit exam. Opening the app shows
  the next exam with a live countdown; the exam page shows it too, with **Add to Google Calendar**.
- **Calendar** (the calendar button on the home screen, or **Study plan** on an exam's page): plan
  study time once or every week on the days you choose, until a date (the exam day by default). The
  month view shows study times and exam days; tick study off when it's done; today's plan is on the
  home screen. Each study time has a **Google Calendar** button that opens Google Calendar with it
  filled in, repeats included, ready to save. **Save all as a calendar file (.ics)** adds everything at
  once to Apple Calendar (open it on iPad) or Google Calendar (Settings → Import on a computer).
  Calendars keep their own copy: after changing a study time in the app, add it there again.

## Using it

1. Open the site: `https://margof94.github.io/study-app/`
2. **Settings → Sync**: enter your GitHub username, `study-data`, and a fine-grained token with
   *Contents: Read and write* on that repo only. Do this on each device.
3. On iPad and iPhone: Safari → Share → **Add to Home Screen** to install it as an app.
4. **Import file** → choose the workbook → pick the sheets → Import.

### The file layout

One row per question under a heading row (a title above it is fine). Recognised headings, in English
or Japanese:

| Heading | Meaning |
|---|---|
| `Q#` (or ID, No.) | The question's number; how an updated file finds the question it replaces |
| `Question` | The question |
| `Answer options` | All options in one cell, separated by blank lines, **or** one column each: `Option A`, `Option B`… |
| `Correct answer` | The option's text, letter(s) (`B`, `A,C`) or number(s) (`2`, `1,3`). If empty, `Correct: 2` at the start of the explanation is used |
| `Overall explanation`, `Domain`, `Reference` | Optional |
| `Set` | Optional: which question set (exported files have it) |

### Handwriting on iPad

Tap **Write**. With **Pencil only** (the default), Apple Pencil writes and your finger scrolls, so your
hand never leaves marks. Handwriting over a question is stored in page units: the question is laid
out at a fixed page width and scaled to the screen, so marks stay on the same words on every device and
in both orientations. On iPads and computers that page fills the reading column in every mode, so
Clean, Notes and Write look exactly the same; phones use a narrower page. A question you wrote on keeps
the layout it was written on (with a link to switch it to the current one).

## Data

Two repositories:

- `study-app` (this repo, public): the app's code only. **Never** put question files here.
- `study-data` (private): your data.

```
study-data/
  study.json                         exams, question sets, study sessions (and where you were in each), settings
  exams/<exam>/questions.json        questions
  exams/<exam>/notes.json            typed notes and highlights
  exams/<exam>/progress.json         answers (each one kept, the latest 100 per question) and flags
  exams/<exam>/links.json            links on questions and on the exam
  exams/<exam>/link-groups.json      the exam's groups of links (names and order)
  exams/<exam>/calendar.json         study time you planned (the exam date is in study.json)
  exams/<exam>/files.json            the list of attached files (name, type, size, question)
  exams/<exam>/files/<id>.<ext>      the attached files themselves
  exams/<exam>/ink/<question>.json   handwriting for one question
  exams/<exam>/pdf-notes/<file>.json your handwriting and notes on one PDF's pages
```

One record per line with sorted keys, so GitHub's history shows exactly what changed. Sync downloads
only files that changed, merges record by record (newest edit wins) and uploads only what differs.
Attached files are uploaded before the list that mentions them, are downloaded on your other devices
after a sync (so they open offline too), and are removed from the repo when you delete them.

## Development

```sh
npm install
npm run dev      # local dev server
npm run check    # type check
npm test         # unit tests
npm run build    # production build into dist/
```

Pushes to the default branch are built, tested and deployed by `.github/workflows/deploy.yml`.
