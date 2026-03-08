import os
from dotenv import load_dotenv
import anthropic
from pypdf import PdfReader

load_dotenv()

# Get the directory where this script is located
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PDF_PATH = os.path.join(SCRIPT_DIR, "college_handbook.pdf")
TEXT_CACHE_PATH = os.path.join(SCRIPT_DIR, "document_text.txt")

# Dummy document class to maintain compatibility with main.py
class DummyDocument:
    def __init__(self, content):
        self.page_content = content


def extract_text_from_pdf():
    """Extract text from PDF and save it locally to avoid slow re-reads."""
    if not os.path.exists(PDF_PATH):
        raise FileNotFoundError(f"PDF file not found at: {PDF_PATH}")
    
    print(f"Loading PDF from: {PDF_PATH}")
    reader = PdfReader(PDF_PATH)
    text = ""
    for page in reader.pages:
        extracted = page.extract_text()
        if extracted:
            text += extracted + "\n"
    
    with open(TEXT_CACHE_PATH, "w", encoding="utf-8") as f:
        f.write(text)
        
    print("Extracted text saved to cache.")
    return text

def load_qa_chain():
    """Returns a callable that mimics the LangChain RetrievalQA interface."""
    
    # Check if we have the extracted text
    if not os.path.exists(TEXT_CACHE_PATH):
        print("Text cache not found. Extracting from PDF...")
        context_text = extract_text_from_pdf()
    else:
        print("Loading text from cache...")
        with open(TEXT_CACHE_PATH, "r", encoding="utf-8") as f:
            context_text = f.read()

    # Initialize Anthropic client
    client = anthropic.Anthropic()

    # Create a closure that matches the old qa_chain(question) signature
    def qa_callable(query: str):
        prompt = f"""You are a helpful college assistant. Answer the user's question based strictly on the provided handbook text below.
If the answer is not in the text, say you don't know.

User Question: {query}

Handbook Text:
{context_text}"""
        
        print("Sending request to Anthropic Claude...")
        response = client.messages.create(
            model="claude-3-haiku-20240307",
            max_tokens=300,
            temperature=0.0,
            messages=[
                {"role": "user", "content": prompt}
            ]
        )
        
        answer_text = response.content[0].text
        
        # Return dict conforming to what main.py expects
        return {
            "result": answer_text,
            "source_documents": [DummyDocument("College Handbook")]
        }

    return qa_callable
