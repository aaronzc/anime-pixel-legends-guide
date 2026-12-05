#!/usr/bin/env python3
"""Regression tests for clean URL preview routing (no network)."""
import importlib.util
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("clean_preview", Path(__file__).with_name("serve-static-clean-urls.py"))
if spec is None or spec.loader is None:
    raise RuntimeError("Preview server module could not be loaded")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

class CleanRouteTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root / "index.html").write_text("home")
        (self.root / "404.html").write_text("not found")
        self.handler = object.__new__(mod.CleanUrlHandler)
        self.handler.root = self.root
    def test_flat_parent_with_child_directory(self):
        (self.root / "words").mkdir()
        (self.root / "words.html").write_text("word index")
        (self.root / "words" / "food.html").write_text("food")
        self.assertEqual(self.handler.translate_path("/words"), str(self.root / "words.html"))
    def test_nested_flat_leaf(self):
        (self.root / "words").mkdir()
        (self.root / "words" / "food.html").write_text("food")
        self.assertEqual(self.handler.translate_path("/words/food"), str(self.root / "words" / "food.html"))
    def test_directory_index_remains_supported(self):
        (self.root / "directory").mkdir()
        (self.root / "directory" / "index.html").write_text("dir")
        self.assertEqual(self.handler.translate_path("/directory"), str(self.root / "directory" / "index.html"))
    def test_flat_route_and_query(self):
        (self.root / "codes.html").write_text("codes")
        self.assertEqual(self.handler.translate_path("/codes?x=1"), str(self.root / "codes.html"))
    def test_root(self):
        self.assertEqual(self.handler.translate_path("/"), str(self.root / "index.html"))
    def test_outside_export_refused(self):
        self.assertEqual(self.handler.translate_path("/../../private"), str(self.root / "404.html"))

if __name__ == "__main__":
    unittest.main()
