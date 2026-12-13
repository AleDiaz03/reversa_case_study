"""Visor estático: los datos que lleva embebidos y que el HTML se genera completo."""
import json
import re
from pathlib import Path

import pytest

from bocm_consol import db, pipeline, site

ROOT = Path(__file__).parent.parent


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    d = tmp_path_factory.mktemp("site")
    result = pipeline.build(d / "t.db", ROOT / "data" / "raw", pipeline.read_scope(ROOT / "data" / "scope_ids.txt"))
    conn = db.connect(d / "t.db")
    data = site.build_data(conn, ROOT / "data" / "boe", {op for a in result.applied for op, _ in a.skipped})
    site.write_viewer(data, d / "index.html")
    yield data, d / "index.html"
    conn.close()


def _art(data, norm, name):
    n = next(n for n in data["norms"] if n["name"] == norm)
    return next(a for a in n["articles"] if a["name"] == name)


def at(art, on):
    p = None
    for x in art["points"]:
        if x["from_"] <= on:
            p = x
    return p


def test_viewer_is_a_single_self_contained_file(built):
    _, path = built
    html = path.read_text(encoding="utf-8")
    assert "/*DATA*/null" not in html and "https://cdn" not in html and "<script src" not in html
    payload = re.search(r"const DATA=(.*?);\nconst \$", html, re.S).group(1).replace("<\\/", "</")
    assert len(json.loads(payload)["norms"]) == 7


def test_article_timeline_matches_the_consultation(built):
    data, _ = built
    art = _art(data, "Ley 6/2016", "Artículo 13")
    assert "3.  Quienes ejerzan" not in at(art, "2023-04-15")["text"]
    assert "3.  Quienes ejerzan" in at(art, "2023-04-16")["text"]
    assert {s["pub"] for s in at(art, "2023-04-16")["sources"]} == {"BOCM-20161215-1", "BOCM-20221222-1", "BOCM-20230327-1"}


def test_repealed_and_not_yet_existing_articles(built):
    data, _ = built
    assert at(_art(data, "Ley 4/2012", "Artículo 22"), "2022-12-23")["text"] is None
    assert at(_art(data, "Ley 2/2012", "Artículo 2 bis"), "2012-12-31") is None


def test_status_badges(built):
    data, _ = built
    assert _art(data, "Ley 6/2016", "Artículo 13")["status"] == "verified"
    assert _art(data, "Ley 4/2012", "Artículo 13")["status"] == "review"
    assert _art(data, "Ley 4/2012", "Artículo 23")["status"] == "defect"
    assert at(_art(data, "Ley 4/2012", "Artículo 13"), "2016-01-01")["warnings"]


def test_every_source_has_a_publication_entry_and_a_link(built):
    data, _ = built
    for n in data["norms"]:
        for a in n["articles"]:
            for p in a["points"]:
                for s in p["sources"]:
                    assert data["pubs"][s["pub"]]["url"].startswith("https://www.bocm.es/")


def test_norm_relations(built):
    data, _ = built
    n = next(n for n in data["norms"] if n["name"] == "Ley 6/2016")
    assert {m["pub"] for m in n["modified_by"]} == {"BOCM-20190306-1", "BOCM-20221222-1", "BOCM-20230327-1"}


def test_articles_are_in_document_order(built):
    data, _ = built
    names = [a["name"] for a in next(n for n in data["norms"] if n["name"] == "Ley 1/2015")["articles"]]
    arts = [x for x in names if x.startswith("Artículo")]
    assert arts.index("Artículo 7") + 1 == arts.index("Artículo 7 bis") and arts.index("Artículo 7 bis") + 1 == arts.index("Artículo 8")
