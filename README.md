# RAG Pipeline - College Handbook Q&A

A Retrieval-Augmented Generation (RAG) system that answers questions about the college handbook using FastAPI backend and HTML frontend.

## 🚀 Quick Start

### 1. Setup Environment

```bash
# Activate virtual environment
& c:\Users\HP\Desktop\RAG_PROJECT\venv\Scripts\Activate.ps1
```

### 2. Configure API Keys

Create a `.env` file in the project root:

```
OPENAI_API_KEY=sk-your-actual-openai-key-here
GOOGLE_API_KEY=your-google-api-key-here
```

Get your OpenAI API key from: https://platform.openai.com/account/api-keys

### 3. Start Backend Server

```bash
python -m uvicorn backend.main:app --reload
```

The API will be available at: `http://127.0.0.1:8000`

### 4. Open Frontend

Open `frontend/index.html` in your browser to chat with the system.

## 📚 API Endpoints

### Health Check
```
GET http://127.0.0.1:8000/health
```
Returns server status and API key configuration.

### Chat
```
POST http://127.0.0.1:8000/chat
Content-Type: application/json

{
  "question": "What is the admission process?"
}
```

Response:
```json
{
  "answer": "The admission process involves...",
  "source": "Page text from handbook..."
}
```

### API Documentation
Auto-generated docs available at: `http://127.0.0.1:8000/docs`

## 📁 Project Structure

```
RAG_PROJECT/
├── backend/
│   ├── main.py                 # FastAPI app
│   ├── rag_pipeline.py         # RAG logic
│   ├── pdf_generator.py        # PDF utilities
│   ├── college_handbook.pdf    # Source document
│   ├── faiss_index/            # Vector store (auto-created)
│   └── requirements.txt
├── frontend/
│   └── index.html              # Chat UI
├── requirements.txt            # Main dependencies
├── .env                        # API keys (create this)
└── README.md
```

## 🔧 Features

- **Lazy Loading**: Backend loads chain on first request (fast startup)
- **Error Handling**: Graceful error messages for API/file issues
- **Vector Search**: FAISS for efficient similarity search
- **Source Attribution**: Shows which handbook section answered your question
- **CORS Enabled**: Works with cross-origin requests

## 🛠️ Troubleshooting

### "API key not configured"
- Create `.env` file with your `OPENAI_API_KEY`
- Restart the server

### "PDF file not found"
- Ensure `college_handbook.pdf` is in the `backend/` directory
- Path must be absolute or relative to script location

### "Cannot connect to API"
- Ensure backend is running: `python -m uvicorn backend.main:app --reload`
- Check that it says "Uvicorn running on http://127.0.0.1:8000"

### First request is slow
- First request creates FAISS index from PDF
- Subsequent requests are much faster (cached in memory)

## 📦 Dependencies

- **FastAPI**: Web framework
- **LangChain**: RAG pipeline
- **OpenAI**: LLM
- **FAISS**: Vector database
- **PyPDF**: PDF loading
- **Uvicorn**: ASGI server

See `requirements.txt` for versions.

## 📝 License

Private project for college handbook RAG assistant.
