import html
import re
import uuid
from typing import Callable, Optional

FileHandler = Callable[[str, str], Optional[dict]]

_TABLE_SEPARATOR_RE = re.compile(r'^\|?[\s\-:]+\|')
_PAGE_LINK_RE = re.compile(r'^<page id="(\d+)">(.*)</page>$')


def format_inline(text: str) -> str:
    text = html.escape(text)
    text = re.sub(r'\*\*\*(.+?)\*\*\*', r'<b><i>\1</i></b>', text)
    text = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', text)
    text = re.sub(r'__(.+?)__', r'<b>\1</b>', text)
    text = re.sub(r'\*(.+?)\*', r'<i>\1</i>', text)
    text = re.sub(r'~~(.+?)~~', r'<s>\1</s>', text)
    text = re.sub(r'`([^`]+)`', r'<code class="inline-code">\1</code>', text)
    text = re.sub(r'\[([^\]]+)\]\((https?://[^)]+)\)', r'<a href="\2">\1</a>', text)
    text = re.sub(r'\[([^\]]+)\]\(mailto:[^)]+\)', r'\1', text)
    text = re.sub(r'\[([^\]]+)\]\((?:[^()]+|\([^()]*\))+\)', r'\1', text)
    return text


def _collect_aside(lines: list, start: int):
    aside_lines = []
    i = start
    depth = 1
    while i < len(lines) and depth > 0:
        stripped = lines[i].strip()
        if stripped == '<aside>':
            depth += 1
            aside_lines.append(lines[i])
        elif stripped == '</aside>':
            depth -= 1
            if depth > 0:
                aside_lines.append(lines[i])
        else:
            aside_lines.append(lines[i])
        i += 1
    return aside_lines, i


_BULLET_RE = re.compile(r'^(\s*)[-*+]\s+(.*)')
_NUMBER_RE = re.compile(r'^(\s*)\d+[.)]\s+(.*)')


def _parse_list(lines: list, i: int, indent: int, ordered: bool):
    item_re = _NUMBER_RE if ordered else _BULLET_RE
    items = []
    while i < len(lines):
        m = item_re.match(lines[i])
        if not m or len(m.group(1)) != indent:
            break
        item = {"content": format_inline(m.group(2)), "items": []}
        i += 1
        if i < len(lines):
            next_bullet = _BULLET_RE.match(lines[i])
            next_number = _NUMBER_RE.match(lines[i])
            sub_m = next_bullet or next_number
            if sub_m and len(sub_m.group(1)) > indent:
                item["items"], i = _parse_list(lines, i, len(sub_m.group(1)), ordered=next_bullet is None)
        items.append(item)
    return items, i


def _is_table_start(lines: list, i: int) -> bool:
    return (
        lines[i].strip().startswith('|')
        and i + 1 < len(lines)
        and bool(_TABLE_SEPARATOR_RE.match(lines[i + 1].strip()))
    )


def parse_lines(lines: list, start: int = 0, file_handler: Optional[FileHandler] = None, inside_callout: bool = False) -> list:
    blocks = []
    i = start

    def is_block_start(j: int) -> bool:
        l = lines[j]
        s = l.strip()
        return (
            not s
            or re.match(r'^#{1,6}\s', l)
            or l.startswith('```')
            or l.startswith('> ')
            or re.match(r'^\s*[-*+]\s+', l)
            or re.match(r'^\s*\d+[.)]\s+', l)
            or s == '<aside>'
            or re.match(r'^!\[', s)
            or re.match(r'^(-{3,}|\*{3,}|_{3,})\s*$', s)
            or _is_table_start(lines, j)
            or _PAGE_LINK_RE.match(s)
        )

    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        if line.startswith('```'):
            code_lines = []
            i += 1
            while i < len(lines) and not lines[i].startswith('```'):
                code_lines.append(lines[i])
                i += 1
            i += 1
            code = '\n'.join(code_lines)
            if code.strip():
                blocks.append({"type": "code", "data": {"code": code}})
            continue

        if re.match(r'^(-{3,}|\*{3,}|_{3,})\s*$', stripped):
            i += 1
            continue

        if stripped == '<aside>':
            aside_lines, i = _collect_aside(lines, i + 1)
            child_blocks = parse_lines(aside_lines, 0, file_handler, inside_callout=True)
            if child_blocks:
                callout_fk = str(uuid.uuid4())
                blocks.append({
                    "type": "callout",
                    "data": {"fk": callout_fk, "items": len(child_blocks), "color": "black"}
                })
                blocks.extend(child_blocks)
            continue

        if line.startswith('> '):
            quote_lines = []
            while i < len(lines) and lines[i].startswith('> '):
                quote_lines.append(lines[i][2:])
                i += 1
            text = format_inline(' '.join(quote_lines).strip())
            if text:
                blocks.append({"type": "paragraph", "data": {"text": f"<i>❝ {text}</i>"}})
            continue

        page_m = _PAGE_LINK_RE.match(stripped)
        if page_m:
            blocks.append({
                "type": "page",
                "data": {"pageId": int(page_m.group(1)), "pageTitle": html.unescape(page_m.group(2))}
            })
            i += 1
            continue

        hm = re.match(r'^(#{1,6})\s+(.+)$', line)
        if hm:
            # editor only knows h1-h3
            level = min(len(hm.group(1)), 3)
            text = format_inline(hm.group(2))
            blocks.append({"type": "header", "data": {"text": text, "level": level}})
            i += 1
            continue

        # greedy so filenames like "title (subtitle).md" still match
        link_m = re.match(r'^\[([^\]]+)\]\((.+)\)\s*$', stripped)
        if link_m and link_m.group(2).lower().endswith('.md'):
            if inside_callout:
                title = link_m.group(1)
                blocks.append({"type": "paragraph", "data": {"text": f"📄 {format_inline(title)}"}})
            i += 1
            continue

        if link_m and file_handler and not re.match(r'^[a-z]+:', link_m.group(2)):
            file_block = file_handler("file", link_m.group(2))
            if file_block:
                blocks.append(file_block)
                i += 1
                continue

        img_m = re.match(r'^!\[([^\]]*)\]\(([^)]+)\)\s*$', stripped)
        if img_m:
            image_block = file_handler("image", img_m.group(2)) if file_handler else None
            if image_block:
                blocks.append(image_block)
            i += 1
            continue

        if _is_table_start(lines, i):
            table_lines = []
            while i < len(lines) and re.match(r'^\|', lines[i].strip()):
                table_lines.append(lines[i].strip())
                i += 1
            rows = [
                [cell.strip() for cell in re.split(r'(?<!\\)\|', row.strip('|'))]
                for row in table_lines
                if not _TABLE_SEPARATOR_RE.match(row)
            ]
            if rows:
                content = [[format_inline(cell) for cell in row] for row in rows]
                blocks.append({
                    "type": "table",
                    "data": {"withHeadings": True, "content": content}
                })
            continue

        if re.match(r'^\s*[-*+]\s+\[[ xX]\]', line):
            items = []
            while i < len(lines) and re.match(r'^\s*[-*+]\s+\[[ xX]\]', lines[i]):
                checked = bool(re.match(r'^\s*[-*+]\s+\[[xX]\]', lines[i]))
                text = re.sub(r'^\s*[-*+]\s+\[[ xX]\]\s*', '', lines[i])
                items.append({"content": format_inline(text), "meta": {"checked": checked}, "items": []})
                i += 1
            blocks.append({"type": "list", "data": {"style": "checklist", "items": items}})
            continue

        bullet_m = _BULLET_RE.match(line)
        number_m = _NUMBER_RE.match(line)
        if bullet_m or number_m:
            ordered = bullet_m is None
            list_m = bullet_m or number_m
            items, i = _parse_list(lines, i, len(list_m.group(1)), ordered)
            blocks.append({"type": "list", "data": {"style": "ordered" if ordered else "unordered", "items": items}})
            continue

        para_lines = [line]
        i += 1
        while i < len(lines) and not is_block_start(i):
            para_lines.append(lines[i])
            i += 1

        text = '<br>'.join(format_inline(p.strip()) for p in para_lines if p.strip())
        if text:
            blocks.append({"type": "paragraph", "data": {"text": text}})

    return blocks


def markdown_to_blocks(md_content: str, file_handler: Optional[FileHandler] = None) -> list:
    return parse_lines(md_content.split('\n'), 0, file_handler)
