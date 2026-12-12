import json, os, pytest
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "public", "data")


def load(name):
    with open(os.path.join(DATA, name)) as f:
        return json.load(f)


def rows(name):
    j = load(name)
    c = j["columns"]
    return [dict(zip(c, r)) for r in j["rows"]]


@pytest.fixture(scope="session")
def manifest():
    return load("manifest.json")


@pytest.fixture(scope="session")
def materials():
    return rows("materials.json")


@pytest.fixture(scope="session")
def stock(materials):
    return [m for m in materials if m["has_stock"]]
