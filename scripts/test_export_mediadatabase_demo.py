"""Exercise the actual sibling generator using only disposable, synthetic metadata."""

from importlib.util import find_spec
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.parse import unquote

SOURCE = Path(__file__).resolve().parents[2] / "Media-Database"
if (sys.version_info < (3, 11) or not SOURCE.is_dir()
        or any(find_spec(name) is None for name in ("lxml", "imdbinfo", "pymediainfo", "jinja2"))
        or not shutil.which("magick") or not shutil.which("rsvg-convert")):
    message = "Run with the Media-Database Python 3.11+ environment, magick and rsvg-convert (see README)."
    if __name__ == "__main__":
        raise SystemExit(message)
    raise unittest.SkipTest(message)

from lxml import html

if __package__:
    from . import export_mediadatabase_demo as demo
else:
    import export_mediadatabase_demo as demo

with patch.object(sys, "path", [str(SOURCE), *sys.path]):
    from src.site_generator import SiteGenerator


class HostedDemoTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.source = self.root / "library"
        self.dest = self.root / "demo"
        for subdir in ("output", "resources"):
            (self.dest / subdir).mkdir(parents=True)
            (self.dest / subdir / "previous").write_text(subdir)
        (self.source / "_data").mkdir(parents=True)
        for directory in ("_resources", "_templates"):
            shutil.copytree(SOURCE / directory, self.source / directory)
        poster = self.root / "test.png"
        subprocess.run(["magick", "-size", "8x8", "xc:navy", str(poster)], check=True)
        for category, kind, _ in demo.CATALOGS:
            images = self.source / "_output" / "images" / category
            images.mkdir(parents=True)
            records = {}
            titles = ["Testing", "Testing?", "Excluded"] if kind == "movie" else ["Show"]
            for idx, title in enumerate(titles):
                key = f"Sample {idx}"
                shutil.copyfile(poster, images / (key + ".png"))
                records[key] = {
                    "title": title, "year": 2004, "votes": 100 - idx, "rating": 8,
                    "stars": "One Actor", "genre": ["Comedy"], "description": "Sample",
                    "directory": {"name": key, "path": "/Volumes/secret"},
                    "file_metadata": {"filename": key, "extension": "mp4", "absolute_path": "/Users/secret"},
                    "episodes": [{"Part 1": {}, "Part 2": {}}],
                }
            (self.source / "_data" / (kind + "_data.json")).write_text(json.dumps(records))

    def export(self):
        demo.export_demo(self.source, self.dest, {"movies": 2}, SiteGenerator)

    def test_complete_exchange_and_curated_navigation(self):
        self.export()
        output = self.dest / "output"
        self.assertFalse((output / "previous").exists())
        self.assertFalse((self.dest / "resources" / "previous").exists())
        self.assertFalse((self.source / "_output" / "index.html").exists())
        page = html.fromstring((output / "index.html").read_text())
        self.assertCountEqual(page.xpath('//img[@class="catalog-list-poster"]/@alt'),
                              ["Testing (2004)", "Testing? (2004)"])
        links = page.xpath("//a[@data-title-details]/@href")
        self.assertCountEqual([unquote(link) for link in links],
                              ["./movies/Testing(2004).html", "./movies/Testing(2004).2.html"] * 2)
        self.assertIn("Testing?", (output / "movies/Testing(2004).2.html").read_text())
        series = (output / "series/Show(2004).html").read_text()
        self.assertIn("2 parts", series)
        self.assertIn("noindex, follow", series)
        self.assertIn('href="./insights.html"', (output / "series.html").read_text())
        insights = (output / "insights.html").read_text()
        rows = json.loads(html.fromstring(insights).get_element_by_id("catalog").text)
        self.assertEqual(len(rows), 5)
        self.assertTrue(all(row["poster"].endswith(".jpg") for row in rows))
        self.assertIn(demo.BASE_URL + "insights.html", insights)
        self.assertIn(demo.GA_MEASUREMENT_ID, insights)
        for path in output.rglob("*.html"):
            text = path.read_text()
            for forbidden in ("secret", "Excluded", "_resources/", "<video"):
                self.assertNotIn(forbidden, text)
        self.assertFalse(any(p.is_symlink() for p in self.dest.rglob("*")))

    def assert_unchanged(self):
        self.assertEqual({str(p.relative_to(self.dest)): p.read_text() for p in self.dest.rglob("*") if p.is_file()},
                         {"output/previous": "output", "resources/previous": "resources"})
        self.assertFalse(list(self.root.glob(".media-export-*")))

    def test_render_failure_restores_working_directory(self):
        original = Path.cwd()
        with patch.object(SiteGenerator, "build_site", side_effect=RuntimeError("render failed")):
            with self.assertRaisesRegex(RuntimeError, "render failed"):
                self.export()
        self.assertEqual(Path.cwd(), original)
        self.assert_unchanged()

    def test_late_failure_preserves_previous_demo(self):
        with patch.object(demo, "build_share_card", side_effect=OSError("disk full")):
            with self.assertRaisesRegex(OSError, "disk full"):
                self.export()
        self.assert_unchanged()

    def test_broken_link_aborts_exchange(self):
        with (self.source / "_templates" / "about.html").open("a") as handle:
            handle.write('<a href="./missing.html">Missing</a>')
        with self.assertRaisesRegex(ValueError, "missing.html"):
            self.export()
        self.assert_unchanged()

    def test_failed_directory_exchange_preserves_previous_demo(self):
        with patch.object(demo.ctypes, "CDLL") as library:
            library.return_value.renamex_np.return_value = -1
            library.return_value.renameat2.return_value = -1
            with self.assertRaises(OSError):
                self.export()
        self.assert_unchanged()

    def test_no_valid_posters_preserves_previous_demo(self):
        shutil.rmtree(self.source / "_output" / "images" / "movies")
        with self.assertRaisesRegex(ValueError, "No renderable movies"):
            self.export()
        self.assert_unchanged()

    def test_empty_optional_live_music_catalog(self):
        (self.source / "_data" / "live_music_data.json").write_text("{}")
        self.export()
        self.assertTrue((self.dest / "output" / "live-music.html").is_file())

    def test_cli_aborts_on_private_data_in_generated_html(self):
        (self.source / "src").symlink_to(SOURCE / "src", target_is_directory=True)
        with (self.source / "_templates" / "about.html").open("a") as handle:
            handle.write("<p>/Volumes/private-library</p>")
        run = subprocess.run(
            [sys.executable, "-B", demo.__file__, "--source", self.source, "--dest", self.dest],
            cwd=self.root, capture_output=True, text=True,
        )
        self.assertNotEqual(run.returncode, 0)
        self.assertIn("Local media reference", run.stderr)
        self.assert_unchanged()


if __name__ == "__main__":
    unittest.main()
