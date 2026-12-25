import html
import re
from typing import List

from models import Page
from page_helpers import load_content

_TAG_RE = re.compile(r"<[^>]*>")


def _strip_html(text: str) -> str:
    return html.unescape(_TAG_RE.sub("", text or ""))


def _list_item_texts(items) -> List[str]:
    texts: List[str] = []
    for item in items or []:
        if isinstance(item, str):
            texts.append(item)
        elif isinstance(item, dict):
            texts.append(str(item.get("content") or item.get("text") or ""))
            texts.extend(_list_item_texts(item.get("items")))
    return texts


def _block_text(block: dict) -> str:
    data = block.get("data") if isinstance(block, dict) else None
    if not isinstance(data, dict):
        return ""
    if isinstance(data.get("text"), str):
        return data["text"]
    if isinstance(data.get("items"), list):
        return " ".join(_list_item_texts(data["items"]))
    if isinstance(data.get("code"), str):
        return data["code"]
    if isinstance(data.get("content"), list):
        return " ".join(str(cell) for row in data["content"] if isinstance(row, list) for cell in row)
    if isinstance(data.get("pageTitle"), str):
        return data["pageTitle"]
    return ""


def search_pages(pages: List[Page], query: str, limit: int = 50) -> List[dict]:
    q = query.strip().lower()
    if not q:
        return []
    title_hits: List[dict] = []
    content_hits: List[dict] = []
    for page in pages:
        base = {
            "id": page.id,
            "title": page.title,
            "parent_id": page.parent_id,
            "icon": page.icon,
            "page_type": page.page_type,
            "snippet": None,
        }
        if q in (page.title or "").lower():
            title_hits.append(base)
            continue
        for block in load_content(page.content).get("blocks", []):
            text = _strip_html(_block_text(block))
            idx = text.lower().find(q)
            if idx >= 0:
                start = max(0, idx - 30)
                end = min(len(text), idx + len(q) + 50)
                base["snippet"] = ("…" if start > 0 else "") + text[start:end] + ("…" if end < len(text) else "")
                content_hits.append(base)
                break
    return (title_hits + content_hits)[:limit]
