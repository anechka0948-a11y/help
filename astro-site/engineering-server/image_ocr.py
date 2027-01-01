import json
import os
import subprocess
import sys


def recognize(data):
    env = {**os.environ, "OMP_THREAD_LIMIT": "1"}
    result = subprocess.run(
        ["tesseract", "stdin", "stdout", "-l", "rus+eng"],
        input=data, capture_output=True, check=True, timeout=20, env=env,
    )
    return result.stdout.decode("utf-8").strip()


if __name__ == "__main__":
    try:
        payload = {"text": recognize(sys.stdin.buffer.read())}
    except (OSError, UnicodeError, subprocess.SubprocessError):
        payload = {"error": "reader"}
    sys.stdout.buffer.write(json.dumps(payload, ensure_ascii=False).encode("utf-8"))
