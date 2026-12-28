"""
FAISS + Sentence Transformers RAG Engine for Digital Krishi Officer.
Supports .txt, .pdf, and .docx agricultural knowledge documents.
Usage:
  python rag_engine.py query "How to manage wheat yellow rust?" --top-k 3
"""
import argparse
import json
import os
from pathlib import Path

import faiss
import numpy as np
from sentence_transformers import SentenceTransformer

KNOWLEDGE_DIR = Path(__file__).resolve().parent.parent / "knowledge"
INDEX_PATH = Path(__file__).resolve().parent / "faiss_index.bin"
META_PATH = Path(__file__).resolve().parent / "chunks_meta.json"
MODEL_NAME = os.environ.get("RAG_EMBEDDING_MODEL", "all-MiniLM-L6-v2")


def extract_text(file_path: Path) -> str:
    suffix = file_path.suffix.lower()
    if suffix == ".txt":
        return file_path.read_text(encoding="utf-8", errors="ignore")
    if suffix == ".pdf":
        from pypdf import PdfReader
        reader = PdfReader(str(file_path))
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    if suffix == ".docx":
        from docx import Document
        doc = Document(str(file_path))
        return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
    return ""


def chunk_text(text: str, chunk_size: int = 500, overlap: int = 80) -> list[str]:
    words = text.split()
    if not words:
        return []
    chunks = []
    step = max(1, chunk_size - overlap)
    for i in range(0, len(words), step):
        chunk = " ".join(words[i : i + chunk_size]).strip()
        if chunk:
            chunks.append(chunk)
    return chunks


def build_index(model: SentenceTransformer):
    chunks_meta = []
    texts = []
    if not KNOWLEDGE_DIR.exists():
        return None, []

    for file_path in sorted(KNOWLEDGE_DIR.iterdir()):
        if file_path.suffix.lower() not in {".txt", ".pdf", ".docx"}:
            continue
        raw = extract_text(file_path)
        for idx, chunk in enumerate(chunk_text(raw)):
            texts.append(chunk)
            chunks_meta.append({
                "source": file_path.name,
                "chunkIndex": idx,
                "content": chunk,
            })

    if not texts:
        return None, []

    embeddings = model.encode(texts, normalize_embeddings=True).astype("float32")
    index = faiss.IndexFlatIP(embeddings.shape[1])
    index.add(embeddings)

    faiss.write_index(index, str(INDEX_PATH))
    META_PATH.write_text(json.dumps(chunks_meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return index, chunks_meta


def query_index(query_text: str, top_k: int = 3):
    model = SentenceTransformer(MODEL_NAME)
    if INDEX_PATH.exists() and META_PATH.exists():
        index = faiss.read_index(str(INDEX_PATH))
        chunks_meta = json.loads(META_PATH.read_text(encoding="utf-8"))
    else:
        index, chunks_meta = build_index(model)

    if index is None or not chunks_meta:
        return []

    q_vec = model.encode([query_text], normalize_embeddings=True).astype("float32")
    scores, indices = index.search(q_vec, min(top_k, len(chunks_meta)))
    results = []
    for score, idx in zip(scores[0], indices[0]):
        if idx < 0 or idx >= len(chunks_meta):
            continue
        item = dict(chunks_meta[idx])
        item["score"] = float(score)
        results.append(item)
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["build", "query"])
    parser.add_argument("text", nargs="?", default="")
    parser.add_argument("--top-k", type=int, default=3)
    args = parser.parse_args()

    if args.action == "build":
        m = SentenceTransformer(MODEL_NAME)
        _, meta = build_index(m)
        print(json.dumps({"indexedChunks": len(meta)}))
    else:
        print(json.dumps({"results": query_index(args.text, args.top_k)}, ensure_ascii=False))
