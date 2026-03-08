from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from backend.rag_pipeline import load_qa_chain
import os

# Load environment variables from .env file
load_dotenv()

app = FastAPI(
    title="RAG Pipeline API",
    version="1.0.0",
    description="Retrieval-Augmented Generation API"
)

# Enable CORS (allow frontend access)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global variables for lazy initialization
qa_chain = None
init_error = None


# -------------------------------
# Request Model
# -------------------------------
class Question(BaseModel):
    question: str


# -------------------------------
# Root Endpoint (No more 404)
# -------------------------------
@app.get("/")
def root():
    return {"message": "RAG API is running successfully 🚀"}


# -------------------------------
# Health Check Endpoint
# -------------------------------
@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "api_key_configured": bool(os.getenv("ANTHROPIC_API_KEY"))
    }


# -------------------------------
# Chat Endpoint
# -------------------------------
@app.post("/chat")
def chat(query: Question):
    global qa_chain, init_error

    # Check API key
    if not os.getenv("ANTHROPIC_API_KEY"):
        raise HTTPException(
            status_code=500,
            detail="Anthropic API key not configured. Add ANTHROPIC_API_KEY to .env file."
        )

    # Lazy load QA chain (first request only)
    if qa_chain is None and init_error is None:
        try:
            print("Loading QA chain...")
            qa_chain = load_qa_chain()
            print("QA chain loaded successfully!")
        except Exception as e:
            init_error = str(e)
            raise HTTPException(
                status_code=500,
                detail=f"Failed to initialize QA chain: {init_error}"
            )

    # If initialization previously failed
    if init_error:
        raise HTTPException(
            status_code=500,
            detail=f"QA chain initialization failed: {init_error}"
        )

    # Process question
    try:
        result = qa_chain(query.question)

        answer = result.get("result", "No answer generated.")
        source_docs = result.get("source_documents", [])

        source_text = (
            source_docs[0].page_content if source_docs else "No source found"
        )

        return {
            "answer": answer,
            "source": source_text
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error processing question: {str(e)}"
        )