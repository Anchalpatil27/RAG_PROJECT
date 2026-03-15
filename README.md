# CampusIQ 2.0

**[Open the live demo](https://anchalpatil27.github.io/RAG_PROJECT/)** · [Architecture](#architecture) · [Run locally](#run-locally) · [Tests](#tests)

CampusIQ answers questions about college handbooks, slides, notes and scans. It runs retrieval and answer generation in the browser. Open a citation to see the highlighted passage on the original page.

![CampusIQ showing three searchable campus documents and suggested questions](docs/images/home.png)

## Example queries and document scope

1. Ask **How much is the hostel fee?** The sample handbook lists 50,000 per year. Click **1** to verify it alongside the tuition and exam fees.
2. Ask **When is the library open?** The answer comes from *Student Services*. Select *College Handbook* alone to see how document scope changes retrieval.
3. Drag in a document or select **Upload files**. Ask a question, then open **Chat history** after reloading to revisit its sources.

The three sample PDFs contain fictional policies. Never treat them as official college guidance.

<details>
<summary>See a highlighted citation and the mobile layout</summary>

![The fee table highlighted on the original handbook page](docs/images/preview.png)

<img src="docs/images/mobile.png" alt="CampusIQ mobile layout" width="320">

</details>

## Workspace features

- Ask **How much is the hostel fee and when is the library open?** Follow both citations. Select **Inspect pipeline** to compare keyword and vector ranks for each part of the question.
- In **Study Studio**, create up to 12 cards from one file or the full library. FLAN-T5 drafts questions and tries to answer them from the passage. Cards that fail checks use fill-in-the-blank prompts. MiniLM helps choose distractors. Switch to **Quiz** for feedback and a score.
- In **Knowledge Graph**, select a term to see connected documents. Each edge means the term occurs in that document. Open the underlying passages to inspect the evidence.
- In **RAG Lab**, run the [100-question benchmark](campus/src/benchmark.js) and inspect individual misses. The dashboard reports retrieval quality and timing on your device.
- In the production build, open **Settings → Offline workspace** and download the assets. Wait for **Ready offline** before disconnecting. Use your browser’s install option where supported. Updates and browser storage eviction can require another download.

### Retrieval benchmark

A local Chrome run on the three included PDFs produced these results. Each of 25 topics has four queries and one labeled document, page and heading. Some topics share a heading. The test measures retrieval on this small sample. It does not establish factual accuracy or performance on new documents.

| Method | Top 1 | Recall@3 | MRR@3 |
| --- | ---: | ---: | ---: |
| BM25 | 79% | 86% | 0.825 |
| Hybrid | 94% | 99% | 0.962 |

## Architecture

GitHub Pages serves static files. PDF processing and inference happen on the visitor’s device. There is no API key, application server, or shared vector database.

```mermaid
flowchart TB
    Site["GitHub Pages"] -->|App, samples, model files| UI
    subgraph Browser["Visitor's browser"]
        UI["CampusIQ interface"] --> Parser["PDF.js, Tesseract OCR, Office XML or text"]
        UI <--> Cache["Service worker and Cache Storage"]
        Segments --> Graph["Term and document graph"]
        Memory --> Deck["Study Studio"]
        Search --> Lab["Timings and evaluation"]
        Parser --> Segments["Passages with page numbers and coordinates"]
        Segments --> Index
        UI <-->|Files, chats, preferences| Local[("IndexedDB")]
        subgraph Worker["Inference web worker"]
            Index["MiniLM embeddings and BM25 statistics"] --> Memory[("In-memory vector index")]
            Memory --> Search["Hybrid retrieval"]
            Search -->|Evidence by subquestion| Generator["FLAN-T5 Small"]
        end
        UI -->|Question and document scope| Search
        Search -->|Ranked matches| UI
        Generator -->|Checked draft or excerpt| UI
        UI --> Preview["Highlighted source preview"]
    end
```

### From question to answer

```mermaid
flowchart TD
    Q["Question split into up to three parts"] --> S{"MiniLM available?"}
    S -->|Yes| H["Fuse cosine and BM25 ranks"]
    S -->|No| K["Rank with BM25"]
    H --> M{"Relevant passage found?"}
    K --> M
    M -->|No| N["Ask for clarification or another PDF"]
    M -->|Yes| G{"Generation enabled and available?"}
    G -->|Yes| T["Draft from each selected passage"]
    T --> V{"Word and number checks pass?"}
    V -->|Yes| A["Show generated answer"]
    V -->|No| E["Quote the source"]
    G -->|No| E
    E --> C["Show citations and relevance scores"]
    A --> C
```

| Component | Implementation |
| --- | --- |
| [PDF ingestion](campus/src/pdf.js) | PDF.js extracts text and line positions. Each passage stays on one page so its highlight maps back to the PDF. |
| [Ranking](campus/src/search.js) | Normalized 384-dimensional MiniLM embeddings and BM25 statistics, 68% cosine similarity and 32% weighted keyword overlap. Only matches above the thresholds appear. |
| [Inference](campus/src/model.worker.js) | Transformers.js and ONNX Runtime run quantized models in a worker. Embeddings are reused within a session. |
| [Interface](campus/src/main.js) | Document selection, follow-up questions, chat search, dark mode, answer controls and local persistence. |

A match percentage measures **retrieval relevance**, not factual accuracy. Each answer part cites its own passage. Explicit comparisons can sum or subtract two amounts with the same recurring period. The app makes no currency conversions. Word and number checks cannot guarantee that a generated answer is correct, especially for tables and multi-part questions.

## Local storage and processing limits

- The initial AI query can download about **140 MB** of model and runtime files. The browser may cache these files. Turn generation off in Settings to read excerpts directly.
- The app sends no questions or uploaded documents to a hosted model. Anyone using the same browser profile can see saved material. Deleting an upload also removes chats citing it. Settings lets you clear chat history.
- Up to 12 uploads, 15 MB and 120 pages per PDF, 700 passages per document and 1,200 total. Storage quotas can limit persistence.
- The models work best in English. English OCR runs on PNG, JPEG, WebP and up to 12 PDF pages without text per file. DOCX and PPTX imports use paragraph text. Slides use numbered slide XML files. TXT, Markdown and DOCX use generated pages. Formatting and embedded images in Office files are omitted. Unlock protected PDFs first. Complex layouts may affect reading order.

## Run locally

Use Node.js 24+, npm and curl. [Asset preparation](campus/tools/prepare.mjs) downloads pinned public weights from Hugging Face on the first build and generates the two additional sample guides. See [model and software credits](campus/public/NOTICE.txt).

```sh
git clone https://github.com/Anchalpatil27/RAG_PROJECT.git
cd RAG_PROJECT/campus
npm ci --ignore-scripts
npm run dev
```

Use the localhost URL that Vite prints. To preview the production version, run `npm run build` followed by `npm run preview`.

## Tests

Run these commands inside `campus/` with Chrome installed.

```sh
npm test
npm run build
npm run test:browser
```

The [feature suite](campus/tests/features.mjs) exercises multi-document answers, evaluation, graph navigation, study cards, quizzes, Office and text imports, image OCR and scanned PDF highlights after an offline reload. The [unit tests](campus/tests/search.test.mjs) cover passage coordinates, ranking, unsupported claims and follow-up scope. The [browser suite](campus/tests/browser.mjs) serves the production build under `/RAG_PROJECT/`, checks generated answers and source navigation, uploads two PDFs, and verifies history, removal, mobile layout and network isolation.

## Deployment

The public site serves the root of the `gh-pages` branch. Only the static build from `campus/dist/` belongs there. From the project root, run `bash campus/tools/publish.sh` to rebuild, test and publish a release with repository write access. The [optional Actions template](campus/tools/campusiq-pages.yml) is inactive.
