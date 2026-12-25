import json
from typing import Optional

from sqlalchemy.orm import Session

from models import Page
from schemas import PageUpdate


def load_content(raw) -> dict:
    if isinstance(raw, dict):
        return raw
    try:
        content = json.loads(raw) if raw else {}
    except (json.JSONDecodeError, TypeError):
        content = {}
    if not isinstance(content, dict):
        content = {}
    content.setdefault("blocks", [])
    return content


def page_to_dict(page: Page, include_content: bool = True) -> dict:
    data = {
        "id": page.id,
        "title": page.title,
        "parent_id": page.parent_id,
        "page_type": page.page_type,
        "is_favorite": bool(page.is_favorite),
        "icon": page.icon,
        "header": page.header,
        "order": page.order,
        "user_id": page.user_id,
        "created_at": page.created_at.isoformat() if page.created_at else None,
        "updated_at": page.updated_at.isoformat() if page.updated_at else None,
    }
    if include_content:
        data["content"] = load_content(page.content)
    return data


def find_user_page(db: Session, page_id: int, user_id: str) -> Optional[Page]:
    return db.query(Page).filter(
        Page.id == page_id,
        Page.user_id == user_id
    ).first()


def is_outdated(page: Page, page_data: PageUpdate) -> bool:
    if page_data.content is None or "base_time" not in page_data.model_fields_set:
        return False
    current = load_content(page.content)
    if current["blocks"] == page_data.content.get("blocks"):
        return False
    return current.get("time") != page_data.base_time


def would_create_cycle(db: Session, page_id: int, new_parent_id: int, user_id: str) -> bool:
    visited: set = set()
    current_id: Optional[int] = new_parent_id
    while current_id is not None:
        if current_id == page_id:
            return True
        if current_id in visited:
            break
        visited.add(current_id)
        row = db.query(Page.parent_id).filter(
            Page.id == current_id,
            Page.user_id == user_id
        ).first()
        current_id = row[0] if row else None
    return False
