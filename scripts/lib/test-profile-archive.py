"""Create a standalone, read-back verified tar.gz. Never extract or remove input."""
import hashlib
import json
import os
from pathlib import Path
import sys
import tarfile


def digest(stream):
    h = hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024 * 1024), b""):
        h.update(chunk)
    return h.hexdigest()


def pack(folder, files):
    source = Path(folder)
    archive = source.with_suffix(".tar.gz")
    expected = {}
    with archive.open("xb") as output:
        os.fchmod(output.fileno(), 0o600)
        with tarfile.open(fileobj=output, mode="w:gz", compresslevel=3) as tar:
            for path in map(Path, files):
                if path.is_symlink() or not (path.is_dir() or path.is_file()):
                    raise ValueError("unexpected profile entry")
                name = path.relative_to(source.parent).as_posix()
                tar.add(path, arcname=name, recursive=False)
                expected[name] = None
                if path.is_file():
                    with path.open("rb") as f:
                        expected[name] = digest(f)
        output.flush()
        os.fsync(output.fileno())
    with tarfile.open(archive, "r:gz") as tar:
        for member in tar:
            if member.isfile():
                with tar.extractfile(member) as data:
                    actual = digest(data)
            elif member.isdir():
                actual = None
            else:
                raise ValueError("unexpected archive entry")
            if expected.pop(member.name) != actual:
                raise ValueError("profile verification failed")
    if expected:
        raise ValueError("missing entries")
    with archive.open("rb") as f:
        return digest(f)


if __name__ == "__main__":
    print(pack(*json.load(sys.stdin)))
