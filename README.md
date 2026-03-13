# CampusIQ

**[Open the live demo](https://anchalpatil27.github.io/RAG_PROJECT/)** · [Architecture](#architecture) · [Run locally](#run-locally) · [Tests](#tests)

CampusIQ answers questions about college handbooks and other PDFs. It runs retrieval and answer generation in the browser. Open a citation to see the highlighted passage on the original page.

![CampusIQ showing three searchable campus documents and suggested questions](docs/images/home.png)

## Try it in a minute

1. Ask **How much is the hostel fee?** The sample handbook lists 50,000 per year. Click **1** to verify it alongside the tuition and exam fees.
2. Ask **When is the library open?** The answer comes from *Student Services*. Select *College Handbook* alone to see how document scope changes retrieval.
3. Drag in a text PDF or select **Upload PDFs**. Ask a question, then open **Chat history** after reloading to revisit its sources.

The three sample PDFs contain fictional policies. Never treat them as official college guidance.

<details>
<summary>See a highlighted citation and the mobile layout</summary>

![The fee table highlighted on the original handbook page](docs/images/preview.png)

<img src="docs/images/mobile.png" alt="CampusIQ mobile layout" width="320">

</details>

## Architecture

GitHub Pages serves static files. PDF processing and inference happen on the visitor’s device. There is no API key, application server, or shared vector database.

```mermaid
flowchart TB
    Site["GitHub Pages"] -->|App, samples, model files| UI
    subgraph Browser["Visitor's browser"]
        UI["CampusIQ interface"] -->|Text PDFs| Parser["PDF.js worker"]
        Parser --> Segments["Passages with page numbers and coordinates"]
        Segments --> Index
        UI <-->|PDFs, chats, preferences| Local[("IndexedDB")]
        subgraph Worker["Inference web worker"]
            Index["MiniLM embeddings"] --> Memory[("In-memory vector index")]
            Memory --> Search["Hybrid retrieval"]
            Search -->|Best match| Generator["FLAN-T5 Small"]
        end
        UI -->|Question and document scope| Search
        Search -->|Up to three matches| UI
        Generator -->|Checked draft or excerpt| UI
        UI --> Preview["Highlighted PDF preview"]
    end
```

### From question to answer

```mermaid
flowchart TD
    Q["Question and optional follow-up context"] --> S{"MiniLM available?"}
    S -->|Yes| H["Combine cosine similarity and keyword overlap"]
    S -->|No| K["Rank by keyword overlap"]
    H --> M{"Relevant passage found?"}
    K --> M
    M -->|No| N["Ask for clarification or another PDF"]
    M -->|Yes| G{"Generation enabled and available?"}
    G -->|Yes| T["Draft from the highest-ranked passage"]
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
| [Ranking](campus/src/search.js) | Normalized 384-dimensional MiniLM embeddings, 68% cosine similarity and 32% weighted keyword overlap. Only matches above the thresholds appear. |
| [Inference](campus/src/model.worker.js) | Transformers.js and ONNX Runtime run quantized models in a worker. Embeddings are reused within a session. |
| [Interface](campus/src/main.js) | Document selection, follow-up questions, chat search, dark mode, answer controls and local persistence. |

A match percentage measures **retrieval relevance**, not factual accuracy. The model uses one passage to draft an answer. Other matches give additional context. Word and number checks cannot guarantee that a generated answer is correct, especially for tables and multi-part questions.

## Privacy and limits

- The initial AI query can download about **140 MB** of model and runtime files. The browser may cache these files. Turn generation off in Settings to read excerpts directly.
- The app sends no questions or uploaded documents to a hosted model. Anyone using the same browser profile can see saved material. Deleting an upload also removes chats citing it. Settings lets you clear chat history.
- Up to 12 uploads, 15 MB and 120 pages per PDF, 700 passages per document and 1,200 total. Storage quotas can limit persistence.
- The models work best in English. Scans need OCR before upload. Unlock protected PDFs first. Complex layouts may affect reading order.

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

The [unit tests](campus/tests/search.test.mjs) cover passage coordinates, ranking, unsupported claims and follow-up scope. The [browser suite](campus/tests/browser.mjs) serves the production build under `/RAG_PROJECT/`, checks generated answers and source navigation, uploads two PDFs, and verifies history, removal, mobile layout and network isolation.

## Deployment

The public site serves the root of the `gh-pages` branch. Only the static build from `campus/dist/` belongs there. From the project root, run `bash campus/tools/publish.sh` to rebuild, test and publish a release with repository write access. The [optional Actions template](campus/tools/campusiq-pages.yml) is inactive.

## Project history

The original [March 8 prototype](https://github.com/Anchalpatil27/RAG_PROJECT/tree/f808e80ca7e6a742584b948b14451c56e709b61d) sent the entire handbook to a hosted model. The earlier Python and HTML files remain for reference. CampusIQ reuses the sample PDF, but its browser application runs independently.

The 30 CampusIQ commits dated March 9–13, 2026 reconstruct a learning schedule. Their timestamps do not represent the original development dates. Deployment history is separate.
