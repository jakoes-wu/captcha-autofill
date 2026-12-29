"""安装命令的测试；对已安装的包运行：python -m unittest tests/test_cli.py"""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from captcha_autofill import cli


def run(*args):
    return subprocess.run([sys.executable, "-m", "captcha_autofill", *args], stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)


class InstallTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.target = Path(self._tmp.name) / "sub" / "ext"

    def test_install_then_update(self):
        first = run("--dir", str(self.target))
        self.assertEqual(first.returncode, 0, first.stderr)
        self.assertIn("Load unpacked", first.stdout)
        for name in ("manifest.json", "content.js", "vendor/model.onnx", "vendor/ddddocr-LICENSE.txt", "licenses/onnxruntime-LICENSE.txt"):
            self.assertTrue((self.target / name).is_file(), name)
        (self.target / "stale.js").write_text("old")
        second = run("--dir", str(self.target))
        self.assertEqual(second.returncode, 0, second.stderr)
        self.assertIn("Updated", second.stdout)
        self.assertFalse((self.target / "stale.js").exists())
        self.assertEqual([p.name for p in self.target.parent.iterdir()], ["ext"])  # 没有残留临时目录

    def test_refuses_foreign_folder(self):
        self.target.mkdir(parents=True)
        (self.target / "mine.txt").write_text("keep")
        result = run("--dir", str(self.target))
        self.assertEqual(result.returncode, 1)
        self.assertEqual((self.target / "mine.txt").read_text(), "keep")

    def test_recovers_from_interrupted_update(self):
        cli.install(self.target)
        backup = self.target.with_name("ext.previous")
        self.target.rename(backup)  # 相当于旧版刚移走、新版还没放好时断电
        self.assertTrue(cli.install(self.target))
        self.assertTrue((self.target / "manifest.json").is_file())
        self.assertFalse(backup.exists())

    def test_keeps_old_version_when_rollback_fails(self):
        cli.install(self.target)
        real, calls = cli.os.replace, []

        def failing(src, dst):
            calls.append(src)
            if len(calls) > 1:  # 移走旧版成功；放新版、回退都失败
                raise OSError("disk error")
            return real(src, dst)

        with mock.patch.object(cli.os, "replace", failing), self.assertRaises(OSError):
            cli.install(self.target)
        self.assertTrue((self.target.with_name("ext.previous") / "manifest.json").is_file())
        self.assertTrue(cli.install(self.target))

    def test_refuses_symlink(self):
        real = Path(self._tmp.name) / "real"
        real.mkdir()
        self.target.parent.mkdir()
        self.target.symlink_to(real)
        self.assertEqual(run("--dir", str(self.target)).returncode, 1)

    def test_version(self):
        self.assertIn(cli.bundled_version(), run("--version").stdout)


if __name__ == "__main__":
    unittest.main()
