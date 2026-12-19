"""Compatibility entry point for the SkyCast dashboard."""

from pathlib import Path
import runpy

application = Path(__file__).resolve().parents[1] / "app.py"
runpy.run_path(str(application), run_name="__main__")
