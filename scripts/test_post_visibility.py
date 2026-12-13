"""Build a small Git-backed Jekyll site to verify draft publication rules."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent.parent


class PostVisibilityTests(unittest.TestCase):
    def test_production_build(self):
        with tempfile.TemporaryDirectory(prefix=".visibility-test-", dir=ROOT) as tmp:
            source = Path(tmp)
            env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
            output = source / "_site"
            posts = source / "_posts"
            posts.mkdir()
            (source / "_plugins").mkdir()
            for name in ["_plugins/post_visibility.rb", "sitemap.xml", "feed.xml"]:
                shutil.copy(ROOT / name, source / name)
            (source / "_config.yml").write_text("url: https://example.org\npermalink: /:title/\n")
            (source / "index.html").write_text(
                "---\n---\n{% for post in site.posts %}{{ post.url }}{% endfor %}"
            )

            def git(*args):
                subprocess.run(["git", *args], cwd=source, env=env, check=True)

            def post(slug, flags=""):
                (posts / f"2020-01-01-{slug}.md").write_text(
                    f"---\ntitle: {slug}\n{flags}\n---\n{slug}\n"
                )

            git("init", "-q")
            post("default")
            post("public", "visible: true")
            post("private", "visible: false")
            post("edited")
            post("unpublished", "published: false")
            git("add", "_posts")
            git("-c", "user.name=Test", "-c", "user.email=test@example.org",
                "-c", "core.hooksPath=/dev/null", "commit", "-qm", "Fixture", "--no-gpg-sign")
            post("edited", "visible: true")
            post("staged", "visible: true")
            git("add", "_posts/2020-01-01-staged.md")
            post("untracked", "visible: true")

            subprocess.run(
                ["bundle", "exec", "ruby", "-E", "UTF-8", "-S", "jekyll", "build",
                 "--source", source, "--destination", output, "--quiet", "--unpublished"],
                cwd=ROOT, env={**env, "JEKYLL_ENV": "production"}, check=True,
            )
            for slug in ["default", "public", "private", "edited", "unpublished", "staged", "untracked"]:
                with self.subTest(slug=slug):
                    public = slug in ("default", "public")
                    self.assertEqual((output / slug / "index.html").exists(), public)
                    for name in ["index.html", "sitemap.xml", "feed.xml"]:
                        self.assertEqual(f"/{slug}/" in (output / name).read_text(), public, name)


if __name__ == "__main__":
    unittest.main()
