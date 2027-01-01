"""Check rendered HTML text without treating Next.js translation data as UI."""
import re
import sys
from html.parser import HTMLParser

ERROR = re.compile(
    r"application error|internal server error|something went wrong|this page could not be found",
    re.I,
)


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.text = []
        self.skip = 0
        self.next_error = False

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "template"):
            self.skip += 1
        if not self.skip and dict(attrs).get("id") == "__next_error__":
            self.next_error = True

    def handle_endtag(self, tag):
        if tag in ("script", "style", "template") and self.skip:
            self.skip -= 1

    def handle_data(self, data):
        if not self.skip:
            self.text.append(data)


def failure(html):
    page = Page()
    page.feed(html)
    page.close()
    if page.next_error:
        return "__next_error__"
    text = " ".join(" ".join(page.text).split())
    if not text:
        return "empty page"
    match = ERROR.search(text)
    return match.group() if match else ""


if __name__ == "__main__":
    print(failure(sys.stdin.buffer.read().decode("utf-8")))
