"""T2 QA: rerun reproducibility. The T2 scripts are re-run in a scratch copy of the repo (published data is never touched)
and the six regenerated files must equal the committed ones. Needs raw/ (Context Flow downloads, git-ignored); skipped without them."""
import json, os, shutil, subprocess, sys
import pytest
from conftest import DATA, ROOT

FILES = ["forecast.json", "forecast_holdout.json", "forecast_adjustment.json", "requirement_forecast.json", "forecast_metrics.json", "series_classification.json"]
RAW = [os.path.join(ROOT, "raw", n) for n in ("train.csv", "holdout.csv", "forecast.csv")]

pytestmark = pytest.mark.skipif(not all(os.path.exists(p) for p in RAW), reason="raw/ Context Flow downloads not present (git-ignored)")


@pytest.fixture(scope="module")
def rerun(tmp_path_factory):
    w = tmp_path_factory.mktemp("rerun")
    shutil.copytree(os.path.join(ROOT, "scripts"), w / "scripts", ignore=shutil.ignore_patterns("__pycache__"))
    shutil.copytree(os.path.join(ROOT, "raw"), w / "raw")
    shutil.copytree(DATA, w / "public" / "data")
    (w / ".cache").mkdir()
    for step in ("t2_backtest.py", "t2_forecast.py", "t2_publish.py"):
        r = subprocess.run([sys.executable, f"scripts/{step}"], cwd=w, capture_output=True, text=True, timeout=900)
        assert r.returncode == 0, f"{step} failed:\n{r.stderr[-1500:]}"
    return w


@pytest.mark.parametrize("name", FILES)
def test_rerun_reproduces_published_file(rerun, name):
    a = json.load(open(os.path.join(DATA, name)))
    b = json.load(open(rerun / "public" / "data" / name))
    assert a["columns"] == b["columns"]
    assert len(a["rows"]) == len(b["rows"])
    assert a["rows"] == b["rows"], f"{name}: a rerun on identical inputs gives different numbers"


def test_rerun_leaves_published_data_untouched(rerun):
    """The scratch run wrote to its own copy; the repo's public/data is the committed one."""
    out = subprocess.run(["git", "status", "--porcelain", "public/data"], cwd=ROOT, capture_output=True, text=True).stdout
    assert out.strip() == ""
