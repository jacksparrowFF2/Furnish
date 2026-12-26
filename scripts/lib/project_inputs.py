"""Read private inputs through the checkout's Node project registry."""
import functools
import os
from pathlib import Path
import subprocess
import tempfile
from contextlib import contextmanager

ROOT = Path(__file__).resolve().parents[2]


def _node(action, value):
    return subprocess.check_output([os.environ.get("FURNISH_NODE") or "node",
                                    str(ROOT / "scripts/lib/project-artifacts.cjs"),
                                    action, str(value)], cwd=ROOT)


@functools.lru_cache(maxsize=None)
def project_dir(slug="1601"):
    return Path(_node("project", slug).decode("utf-8"))


def read_input(file):
    return file.read_bytes() if file.is_file() else _node("read", file.resolve())


@contextmanager
def local_input(file):
    if file.is_file():
        yield file
        return
    # Blender requires a real path. Never unpack over the historical evidence.
    data = read_input(file)
    with tempfile.TemporaryDirectory(dir=ROOT / "verification.noindex", suffix=".noindex") as temp:
        restored = Path(temp) / file.name
        restored.write_bytes(data)
        yield restored
