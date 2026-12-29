"""把随包附带的 Chrome 插件放到固定文件夹，供用户在 chrome://extensions 里加载。

Chrome 不允许程序替用户安装插件，所以这里只负责放文件和提示步骤。
文件夹位置必须固定：Chrome 按路径识别这类插件，换了路径，已启用的网站名单就没了。
"""
import argparse
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

BUNDLED = Path(__file__).resolve().parent / "extension"
# 放在插件文件夹里的标记：只有带标记的文件夹才允许被覆盖，避免删掉用户自己的同名目录
MARKER = ".installed-by-captcha-autofill"


class InstallError(Exception):
    pass


def bundled_version():
    return json.loads((BUNDLED / "manifest.json").read_text(encoding="utf-8"))["version"]


def is_ours(folder):
    return folder.is_dir() and not folder.is_symlink() and (folder / MARKER).is_file()


def install(target):
    """放置或更新插件，返回 True 表示原来已有、本次是更新。目标不是本工具建的就报错，不做改动。"""
    # 更新期间旧版放在这里。位置固定而不是临时目录：中途断电或回退失败时，下次运行能找回
    backup = target.with_name(target.name + ".previous")
    if os.path.lexists(str(backup)) and not is_ours(backup):
        raise InstallError("{} is in the way; move it or choose another folder with --dir".format(backup))
    if backup.exists() and not os.path.lexists(str(target)):
        os.replace(str(backup), str(target))
    if target.is_symlink() or (target.exists() and not target.is_dir()):
        raise InstallError("{} is not a regular folder".format(target))
    is_update = target.is_dir() and any(target.iterdir())
    if is_update and not is_ours(target):
        raise InstallError("{} already exists and was not created by captcha-autofill; choose another folder with --dir".format(target))
    target.parent.mkdir(parents=True, exist_ok=True)
    # 先在同一磁盘备好新版再换名：复制失败时旧版原封不动
    work = Path(tempfile.mkdtemp(prefix=".captcha-autofill-", dir=str(target.parent)))
    try:
        fresh = work / "new"
        shutil.copytree(str(BUNDLED), str(fresh))
        (fresh / MARKER).write_text("", encoding="utf-8")
        if is_update:
            if backup.exists():
                shutil.rmtree(str(backup))
            os.replace(str(target), str(backup))
        elif target.exists():
            target.rmdir()
        try:
            os.replace(str(fresh), str(target))
        except OSError:
            if is_update:
                os.replace(str(backup), str(target))
            raise
    finally:
        shutil.rmtree(str(work), ignore_errors=True)
    if is_update:
        shutil.rmtree(str(backup), ignore_errors=True)
    return is_update


def main(argv=None):
    parser = argparse.ArgumentParser(
        prog="captcha-autofill",
        description="Put the captcha-autofill Chrome extension in a folder, ready to load. Run it again after an upgrade to update that folder.",
    )
    parser.add_argument("--dir", type=Path, default=Path.home() / "captcha-autofill", help="folder for the extension (default: ~/captcha-autofill)")
    parser.add_argument("--version", action="version", version="%(prog)s " + bundled_version())
    args = parser.parse_args(argv)
    target = Path(os.path.abspath(str(args.dir.expanduser())))
    try:
        is_update = install(target)
    except (InstallError, OSError) as e:
        print("captcha-autofill: {}".format(e), file=sys.stderr)
        return 1
    if is_update:
        print("Updated {} to {}".format(target, bundled_version()))
        print("Open chrome://extensions, click the reload button on the extension, then reload your login page.")
    else:
        print("Extension {} is in {}".format(bundled_version(), target))
        print("1. Open chrome://extensions and turn on Developer mode (top right).")
        print('2. Click "Load unpacked" and choose that folder. Keep the folder: Chrome runs the extension from it.')
    return 0
