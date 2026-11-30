#!/usr/bin/env python3
"""Download local ONNX weights for Layer 2 moderation (ruBERT-tiny2-toxic + NSFW) into backend/onnx_models/.

Weights are excluded from git (.gitignore) so the repo stays well under GitHub's 100 MB limit.
If weights are not downloaded yet, backend/app/moderation.py automatically uses fast local fallbacks.
"""

from __future__ import annotations

import argparse
import sys
import urllib.request
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
DEFAULT_MODELS_DIR = BACKEND_DIR / "onnx_models"

MODEL_SPECS: dict[str, dict[str, object]] = {
    "rubert": {
        "subdir": "rubert-tiny2-toxic",
        "description": "cointegrated/rubert-tiny-toxicity (ONNX + tokenizer.json)",
        "files": {
            "model.onnx": "https://huggingface.co/aafoninsky/rubert-tiny-toxicity-onnx/resolve/main/onnx/model_quantized.onnx",
            "tokenizer.json": "https://huggingface.co/aafoninsky/rubert-tiny-toxicity-onnx/resolve/main/tokenizer.json",
        },
        "hf_export_hint": (
            "optimum-cli export onnx --model cointegrated/rubert-tiny-toxicity "
            "backend/onnx_models/rubert-tiny2-toxic"
        ),
    },
    "nsfw": {
        "subdir": "nsfw",
        "description": "Falconsai/nsfw_image_detection (ONNX)",
        "files": {
            "model.onnx": "https://huggingface.co/onnx-community/nsfw_image_detection-ONNX/resolve/main/onnx/model_quantized.onnx",
        },
        "hf_export_hint": (
            "optimum-cli export onnx --model Falconsai/nsfw_image_detection "
            "backend/onnx_models/nsfw"
        ),
    },
}


def download_file(url: str, dest: Path, dry_run: bool = False) -> bool:
    if dry_run:
        print(f"[dry-run] {url} -> {dest}")
        return True
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        print(f"[skip] already exists: {dest} ({dest.stat().st_size:,} bytes)")
        return True
    print(f"[download] {url} -> {dest}")
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "golos-yakutsk-downloader/1.0"})
        with urllib.request.urlopen(req, timeout=60) as resp, dest.open("wb") as out:
            while chunk := resp.read(1024 * 256):
                out.write(chunk)
        print(f"[ok] saved {dest} ({dest.stat().st_size:,} bytes)")
        return True
    except Exception as exc:
        if dest.exists():
            dest.unlink(missing_ok=True)
        print(f"[warn] could not download {url}: {exc}", file=sys.stderr)
        return False


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Download local ONNX moderation models for Golos Gorozhanina.")
    parser.add_argument("--models-dir", type=Path, default=DEFAULT_MODELS_DIR)
    parser.add_argument("--only", choices=["all", "rubert", "nsfw"], default="all")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    targets = ["rubert", "nsfw"] if args.only == "all" else [args.only]
    any_failed = False

    for key in targets:
        spec = MODEL_SPECS[key]
        print(f"\n=== {spec['description']} ===")
        target_dir = args.models_dir / str(spec["subdir"])
        files: dict[str, str] = spec["files"]  # type: ignore[assignment]
        ok = True
        for fname, url in files.items():
            if not download_file(url, target_dir / fname, dry_run=args.dry_run):
                ok = False
        if not ok:
            any_failed = True
            print(
                f"[hint] Export manually with:\n  {spec['hf_export_hint']}\n"
                "Meanwhile, Layer 2 will run using its automatic local fallback.",
                file=sys.stderr,
            )

    return 1 if any_failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
