import streamlit as st
import requests

st.title("🎓 College RAG Chatbot")

question = st.text_input("Ask your question")

if st.button("Ask"):
    response = requests.post(
        "http://localhost:8000/chat",
        json={"question": question}
    )

    if response.status_code == 200:
        data = response.json()
        st.success(data["answer"])
        st.write("Source:")
        st.info(data["source"])
    else:
        st.error("Error connecting to backend")