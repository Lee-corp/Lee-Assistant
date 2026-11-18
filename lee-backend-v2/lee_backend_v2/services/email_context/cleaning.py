"""Turn raw email bodies into compact, quote-free text for the agent."""

import re
from html.parser import HTMLParser

_BLOCK_TAGS = {"br", "p", "div", "tr", "li", "h1", "h2", "h3", "h4", "table", "blockquote"}
_SKIP_TAGS = {"script", "style", "head"}


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._parts: list[str] = []
        self._skip_depth = 0

    def handle_starttag(self, tag, attrs):
        if tag in _SKIP_TAGS:
            self._skip_depth += 1
        elif tag in _BLOCK_TAGS:
            self._parts.append("\n")

    def handle_endtag(self, tag):
        if tag in _SKIP_TAGS and self._skip_depth:
            self._skip_depth -= 1
        elif tag in _BLOCK_TAGS:
            self._parts.append("\n")

    def handle_data(self, data):
        if not self._skip_depth:
            self._parts.append(data)

    def text(self) -> str:
        return "".join(self._parts)


def html_to_text(markup: str) -> str:
    parser = _TextExtractor()
    try:
        parser.feed(markup)
        parser.close()
    except Exception:  # malformed HTML: fall back to a crude tag strip
        return re.sub(r"<[^>]+>", " ", markup)
    return parser.text()


# "On Tue, 3 Nov 2026 at 10:00, Jane <j@x.com> wrote:" (possibly wrapped on two
# lines), the French equivalent, Outlook separators and forwarded headers.
_REPLY_MARKERS = re.compile(
    r"""
    (?:^|\n)[ \t]*(?:
        On\s[^\n]{0,200}(?:\n[^\n]{0,120})?wrote:
      | Le\s[^\n]{0,200}(?:\n[^\n]{0,120})?a\s+écrit\s*:
      | -{2,}\s*(?:Original\sMessage|Message\sd'origine|Forwarded\smessage)\s*-{2,}
      | _{5,}\s*\n\s*From:
      | From:\s[^\n]+\n\s*(?:Sent|Date):
      | De\s?:\s[^\n]+\n\s*(?:Envoy[ée]|Date)\s?:
    )
    """,
    re.IGNORECASE | re.VERBOSE,
)
_SIGNATURE_DELIM = re.compile(r"(?:^|\n)--[ \t]*\n")


def clean_body(text: str, max_chars: int) -> str:
    """Strip quoted replies, signatures and noise, then cap the length."""
    if not text:
        return ""

    text = text.replace("\r\n", "\n").replace("\r", "\n").replace("\u00a0", " ")

    # Cut at the first reply marker, but only if real content precedes it.
    match = _REPLY_MARKERS.search(text)
    if match and text[: match.start()].strip():
        text = text[: match.start()]

    match = _SIGNATURE_DELIM.search(text)
    if match and text[: match.start()].strip():
        text = text[: match.start()]

    lines = [ln.rstrip() for ln in text.split("\n") if not ln.lstrip().startswith(">")]
    text = "\n".join(lines)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()

    if len(text) > max_chars:
        text = text[: max_chars - 1].rstrip() + "…"
    return text

