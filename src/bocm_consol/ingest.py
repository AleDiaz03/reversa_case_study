"""Ingesta: descarga XML del BOCM, los guarda tal cual y registra archivo + huella en `ingested_publication`.

La ingesta NO interpreta el contenido (eso lo hace `classify.py`): solo garantiza que el documento exacto está guardado.

Principios: respetar el robots.txt del BOCM (una petición cada 10 s, User-Agent identificable),
no modificar nunca lo descargado, y ser idempotente (repetir no duplica ni sobrescribe).
"""
import hashlib
import json
import re
import sqlite3
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

import httpx

from .xmlio import parse_publicacion

BASE_URL = "https://www.bocm.es/boletin/CM_Orden_BOCM"
USER_AGENT = "bocm-consol/0.1 (take-home case study; polite crawler, 1 request every 10 s)"
MIN_INTERVAL = 10.0  # Crawl-delay del robots.txt del BOCM
ID_RE = re.compile(r"^BOCM-(\d{4})(\d{2})(\d{2})-(\d+)$")

Fetcher = Callable[[str], bytes]


class FetchError(Exception):
    pass


def xml_url(pub_id: str) -> str:
    m = ID_RE.match(pub_id)
    if not m:
        raise ValueError(f"identificador no válido: {pub_id!r} (esperado BOCM-AAAAMMDD-K)")
    y, mo, d, _ = m.groups()
    return f"{BASE_URL}/{y}/{mo}/{d}/{pub_id}.xml"


class PoliteFetcher:
    """Descarga con una pausa mínima entre peticiones y User-Agent identificable."""

    def __init__(self, min_interval: float = MIN_INTERVAL, client: httpx.Client | None = None,
                 clock: Callable[[], float] = time.monotonic, sleep: Callable[[float], None] = time.sleep):
        self.min_interval = min_interval
        self._client = client or httpx.Client(headers={"User-Agent": USER_AGENT}, follow_redirects=True, timeout=60)
        self._clock, self._sleep = clock, sleep
        self._last: float | None = None

    def __call__(self, url: str) -> bytes:
        if self._last is not None:
            wait = self.min_interval - (self._clock() - self._last)
            if wait > 0:
                self._sleep(wait)
        try:
            resp = self._client.get(url)
        except httpx.HTTPError as e:
            raise FetchError(f"error de red en {url}: {e}") from e
        finally:
            self._last = self._clock()
        if resp.status_code != 200:
            raise FetchError(f"{url} → HTTP {resp.status_code}")
        return resp.content


@dataclass
class Result:
    pub_id: str
    status: str   # downloaded | registered | unchanged | changed | missing | error
    detail: str = ""

    @property
    def ok(self) -> bool:
        return self.status in {"downloaded", "registered", "unchanged"}


def _atomic_write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".part")
    tmp.write_bytes(data)
    tmp.replace(path)


def ingest_one(conn: sqlite3.Connection, pub_id: str, raw_dir: Path, fetch: Fetcher | None,
               manifest: dict) -> Result:
    url = xml_url(pub_id)
    path = raw_dir / f"{pub_id}.xml"
    downloaded = False
    if path.exists():
        data = path.read_bytes()
    elif fetch is None:
        return Result(pub_id, "missing", "no está en disco y se pidió modo sin red")
    else:
        try:
            data = fetch(url)
        except FetchError as e:
            return Result(pub_id, "error", str(e))
        downloaded = True
    try:
        pub = parse_publicacion(data)
    except ValueError as e:
        return Result(pub_id, "error", str(e))
    if pub.id != pub_id:
        return Result(pub_id, "error", f"el XML dice ser {pub.id}")

    digest = hashlib.sha256(data).hexdigest()
    row = conn.execute("SELECT sha256 FROM ingested_publication WHERE pub_id = ?", (pub_id,)).fetchone()
    if row is not None and row["sha256"] != digest:
        return Result(pub_id, "changed", f"la huella no coincide (BD {row['sha256'][:8]}…, archivo {digest[:8]}…); no se sobrescribe nada")
    if downloaded:
        _atomic_write(path, data)
    fetched_at = datetime.now(timezone.utc).isoformat(timespec="seconds") if downloaded else None
    if row is None:
        with conn:
            conn.execute("INSERT INTO ingested_publication (pub_id, file_path, sha256, fetched_at) VALUES (?,?,?,?)",
                         (pub_id, path.as_posix(), digest, fetched_at))
    prev = manifest.get(pub_id, {})
    manifest[pub_id] = {
        "url": url, "file": path.name, "sha256": digest, "bytes": len(data),
        "fetched_at": fetched_at or prev.get("fetched_at"),
    }
    if row is not None:
        return Result(pub_id, "unchanged")
    return Result(pub_id, "downloaded" if downloaded else "registered")


def ingest(conn: sqlite3.Connection, ids: list[str], raw_dir: Path, fetch: Fetcher | None) -> list[Result]:
    """Ingesta idempotente de una lista de identificadores. fetch=None = modo sin red."""
    raw_dir = Path(raw_dir)
    manifest_path = raw_dir / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    results = [ingest_one(conn, i, raw_dir, fetch, manifest) for i in dict.fromkeys(ids)]
    raw_dir.mkdir(parents=True, exist_ok=True)
    text = json.dumps(manifest, indent=2, sort_keys=True, ensure_ascii=False) + "\n"
    if not manifest_path.exists() or manifest_path.read_text() != text:       # no tocar el archivo si no hay cambios
        manifest_path.write_text(text)
    return results
