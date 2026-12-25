import html
import json
import os
import time
from typing import List, Optional
from urllib.parse import urlparse

import anyio
from fastapi import HTTPException
from mcp.server import MCPServer
from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.auth.provider import AccessToken
from mcp.server.auth.settings import AuthSettings
from mcp.server.mcpserver.exceptions import ToolError
from mcp.server.transport_security import TransportSecuritySettings
from sqlalchemy.orm import Session

import page_helpers
import search
from auth import KEYCLOAK_URL, REALM, decode_token
from clipper import MAX_IMAGE_SIZE, ClipError, fetch
from database import SessionLocal
from markdown_export import MarkdownExporter
from markdown_import import FileHandler, markdown_to_blocks
from models import Page
from uploads import UploadError, save_upload

MCP_SERVER_URL = os.environ["MCP_SERVER_URL"]
MCP_CLIENT_ID = os.environ["KEYCLOAK_MCP_CLIENT_ID"]

INSTRUCTIONS = """Molecore is a note-taking app. Pages are written and read as markdown.
Supported markdown: headings (#, ##, ###), paragraphs, **bold**, *italic*, ~~strike~~, `inline code`, links,
bullet, numbered and checklist (- [ ] / - [x]) lists, fenced code blocks and tables.
Wrap content in <aside> and </aside> (each on its own line) to make a callout.
A link to another page is a line of its own: <page id="12">Page title</page>
Images: put pictures from other sites through upload_image first and use the url it returns,
external urls can expire. Header images and image icons need an uploaded url too.
Quotes (> ...) become italic paragraphs. Colors, alignment and toggles can't be written as markdown."""


class KeycloakTokenVerifier:
    async def verify_token(self, token: str) -> Optional[AccessToken]:
        try:
            payload = await anyio.to_thread.run_sync(decode_token, token, MCP_CLIENT_ID)
        except HTTPException:
            return None
        return AccessToken(
            token=token,
            client_id=MCP_CLIENT_ID,
            scopes=[],
            expires_at=payload["exp"],
            subject=payload["sub"],
        )


mcp = MCPServer(
    "Molecore",
    instructions=INSTRUCTIONS,
    token_verifier=KeycloakTokenVerifier(),
    auth=AuthSettings(
        issuer_url=f"{KEYCLOAK_URL}/realms/{REALM}",
        resource_server_url=MCP_SERVER_URL,
        validate_token_resource=False,
    ),
)


class PageMarkdown(MarkdownExporter):
    def __init__(self, user_id: str):
        super().__init__(user_id, [])

    def render_unit(self, blocks: list, i: int, path: str):
        block = blocks[i] if isinstance(blocks[i], dict) else {}
        if block.get("type") != "callout":
            return super().render_unit(blocks, i, path)

        data = block.get("data") if isinstance(block.get("data"), dict) else {}
        count = data.get("items") if isinstance(data.get("items"), int) else 0
        members = blocks[i + 1:i + 1 + count]
        inner = self.render_blocks(members, path)
        return f"<aside>\n{inner}\n</aside>", i + 1 + len(members)

    def render_block(self, block_type: Optional[str], data: dict, path: str) -> str:
        if block_type == "page":
            title = html.escape(data.get("pageTitle") or "Untitled")
            return f'<page id="{data.get("pageId")}">{title}</page>'
        return super().render_block(block_type, data, path)

    def link_target(self, url: str, path: str) -> str:
        return url


def own_uploads(user_id: str) -> str:
    return f"/uploads/{user_id}/"


def image_handler(user_id: str) -> FileHandler:
    def handle(kind: str, src: str) -> Optional[dict]:
        if kind == "image" and src.startswith(("https://", "http://", own_uploads(user_id))):
            return {"type": "image", "data": {"url": src, "width": 100}}
        return None
    return handle


def current_user_id() -> str:
    return get_access_token().subject


def user_pages(db: Session, user_id: str) -> List[Page]:
    return db.query(Page).filter(
        Page.user_id == user_id,
        Page.page_type.notin_(["notepad", "todo"])
    ).order_by(Page.order, Page.id).all()


def get_page_or_fail(db: Session, page_id: int, user_id: str) -> Page:
    page = page_helpers.find_user_page(db, page_id, user_id)
    if not page:
        raise ToolError(f"Page {page_id} not found")
    return page


def save_blocks(page: Page, blocks: list) -> None:
    content = page_helpers.load_content(page.content)
    content["blocks"] = blocks
    content["time"] = int(time.time() * 1000)
    page.content = json.dumps(content)


@mcp.tool()
def list_pages() -> List[dict]:
    """List all pages with id, title, icon and parent_id (pages form a tree)."""
    user_id = current_user_id()
    with SessionLocal() as db:
        return [
            {"id": p.id, "title": p.title, "icon": p.icon, "parent_id": p.parent_id}
            for p in user_pages(db, user_id)
        ]


@mcp.tool()
def search_pages(query: str) -> List[dict]:
    """Search page titles and content. Returns matching pages with a text snippet."""
    user_id = current_user_id()
    with SessionLocal() as db:
        return search.search_pages(user_pages(db, user_id), query[:200])


@mcp.tool()
def read_page(page_id: int) -> str:
    """Read a page as markdown, starting with its title as a # heading."""
    user_id = current_user_id()
    with SessionLocal() as db:
        page = get_page_or_fail(db, page_id, user_id)
        blocks = page_helpers.load_content(page.content)["blocks"]
        body = PageMarkdown(user_id).render_blocks(blocks, "")
        return f"# {page.title}\n\n{body}"


@mcp.tool()
def create_page(title: str, markdown: str, parent_id: Optional[int] = None, icon: Optional[str] = None) -> dict:
    """Create a new page. markdown is the page body without the title heading.
    Set parent_id to put the page below another page, icon can be an emoji."""
    user_id = current_user_id()
    with SessionLocal() as db:
        if parent_id is not None:
            get_page_or_fail(db, parent_id, user_id)

        page = Page(
            title=title[:500],
            content=json.dumps({
                "time": int(time.time() * 1000),
                "blocks": markdown_to_blocks(markdown, image_handler(user_id)),
                "version": "2.28.2",
            }),
            parent_id=parent_id,
            page_type="normal",
            icon=icon,
            user_id=user_id,
        )
        db.add(page)
        db.commit()
        return {"id": page.id, "title": page.title}


@mcp.tool()
def append_to_page(page_id: int, markdown: str) -> str:
    """Add markdown content to the end of a page. Existing content stays untouched,
    so prefer this over replace_page_content whenever possible."""
    user_id = current_user_id()
    with SessionLocal() as db:
        page = get_page_or_fail(db, page_id, user_id)
        blocks = page_helpers.load_content(page.content)["blocks"]
        save_blocks(page, blocks + markdown_to_blocks(markdown, image_handler(user_id)))
        db.commit()
        return f"Appended to page {page_id}"


@mcp.tool()
def replace_page_content(page_id: int, markdown: str) -> str:
    """Replace the whole body of a page with new markdown. Formatting that markdown can't express
    (colors, alignment, toggles, image sizes, files and audio) is lost, so read the page first
    and only use this when the user wants the page rewritten."""
    user_id = current_user_id()
    with SessionLocal() as db:
        page = get_page_or_fail(db, page_id, user_id)
        save_blocks(page, markdown_to_blocks(markdown, image_handler(user_id)))
        db.commit()
        return f"Replaced content of page {page_id}"


@mcp.tool()
def update_page(
    page_id: int,
    title: Optional[str] = None,
    icon: Optional[str] = None,
    header: Optional[str] = None,
    parent_id: Optional[int] = None,
    order: Optional[int] = None,
) -> str:
    """Change page settings, only the given fields change. icon is an emoji or an uploaded image url,
    header is an uploaded image url (empty string removes icon or header). parent_id moves the page
    below another page, order sets its position among its sibling pages (lowest first)."""
    user_id = current_user_id()
    for value in (icon, header):
        if value and "/" in value and not value.startswith(own_uploads(user_id)):
            raise ToolError("Images have to be uploaded with upload_image first")

    with SessionLocal() as db:
        page = get_page_or_fail(db, page_id, user_id)
        if parent_id is not None:
            get_page_or_fail(db, parent_id, user_id)
            if parent_id == page_id or page_helpers.would_create_cycle(db, page_id, parent_id, user_id):
                raise ToolError("That parent would create a circular reference")
            page.parent_id = parent_id
        if title is not None:
            page.title = title[:500]
        if icon is not None:
            page.icon = icon or None
        if header is not None:
            page.header = header or None
        if order is not None:
            page.order = order
        db.commit()
        return f"Updated page {page_id}"


@mcp.tool()
def upload_image(url: str) -> str:
    """Download an image (JPEG, PNG, GIF or WebP) from an https url into Molecore and return its new url.
    Use that url for images in markdown, page icons and header images."""
    user_id = current_user_id()
    if not url.startswith("https://"):
        raise ToolError("Only https urls are allowed")

    try:
        image, _, _ = fetch(url, MAX_IMAGE_SIZE, timeout=30)
    except ClipError as e:
        raise ToolError(e.detail)

    filename = os.path.basename(urlparse(url).path)
    try:
        return save_upload(user_id, image, filename, "auto")
    except UploadError as e:
        raise ToolError(e.detail)


def create_app():
    return mcp.streamable_http_app(
        stateless_http=True,
        json_response=True,
        transport_security=TransportSecuritySettings(allowed_hosts=[urlparse(MCP_SERVER_URL).netloc]),
    )
