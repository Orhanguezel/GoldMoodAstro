import runpy
import unittest
from pathlib import Path

failure = runpy.run_path(str(Path(__file__).with_name("site-health-content.py")))["failure"]


class HealthTest(unittest.TestCase):
    def test_translation_payload(self):
        self.assertEqual(failure(
            '<main>Welcome</main><script>self.__next_f.push([1,'
            '"ui_500_subtitle: Something went wrong on our end."])</script>'
        ), "")

    def test_rendered_errors(self):
        for html in (
            "<main>Something <b>went</b> wrong</main>",
            "<h1>Internal&nbsp;Server Error</h1>",
            "<title>Application error</title>",
            "<div>This page could not be found</div>",
            '<html id="__next_error__"><body>Retry</body></html>',
            "<script>translations()</script>",
        ):
            with self.subTest(html=html):
                self.assertTrue(failure(html))


if __name__ == "__main__":
    unittest.main()
