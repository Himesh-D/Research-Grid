"""Literature retrieval adapter (OpenAlex + Crossref DOI verification, LIT-01).

Handles rate limits, timeouts, deduplication, abstract-only flagging, and API
outages gracefully. Never fabricates papers, authors, citations, or DOIs.
"""

from __future__ import annotations

import os
import re
from typing import Any, Callable

import httpx

from app.schemas import PaperRecord

HTTPGetFn = Callable[[str, dict[str, str], dict[str, Any], float], tuple[int, dict[str, Any]]]


class LiteratureAPIError(RuntimeError):
    """Raised when an external literature API fails or times out."""


def default_http_get(
    url: str,
    headers: dict[str, str],
    params: dict[str, Any],
    timeout_s: float,
) -> tuple[int, dict[str, Any]]:
    try:
        with httpx.Client(timeout=timeout_s) as client:
            resp = client.get(url, headers=headers, params=params)
            if resp.status_code >= 400:
                return resp.status_code, {}
            return resp.status_code, resp.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise LiteratureAPIError(f"Literature API request failed for {url}: {exc}") from exc


def normalize_doi(doi: str | None) -> str | None:
    if not doi:
        return None
    cleaned = doi.strip().lower()
    for prefix in ("https://doi.org/", "http://doi.org/", "doi:"):
        if cleaned.startswith(prefix):
            cleaned = cleaned[len(prefix) :].strip()
    return cleaned or None


def _normalize_title(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()


def _reconstruct_abstract(inverted_index: dict[str, list[int]] | None) -> str | None:
    if not inverted_index or not isinstance(inverted_index, dict):
        return None
    positions: dict[int, str] = {}
    for word, idxs in inverted_index.items():
        if isinstance(idxs, list):
            for idx in idxs:
                positions[int(idx)] = str(word)
    if not positions:
        return None
    return " ".join(positions[k] for k in sorted(positions))


def deduplicate_papers(papers: list[PaperRecord]) -> list[PaperRecord]:
    """Deduplicate papers by normalized DOI first, then normalized title + year."""
    seen_dois: set[str] = set()
    seen_title_years: set[tuple[str, int | None]] = set()
    result: list[PaperRecord] = []

    for paper in papers:
        norm_doi = normalize_doi(paper.doi)
        if norm_doi:
            if norm_doi in seen_dois:
                continue
            seen_dois.add(norm_doi)
        key = (_normalize_title(paper.title), paper.publication_year)
        if key in seen_title_years:
            continue
        seen_title_years.add(key)
        result.append(paper.model_copy(update={"doi": norm_doi}))

    return result


class LiteratureClient:
    """OpenAlex search + optional Crossref DOI verification client."""

    openalex_url = "https://api.openalex.org/works"
    crossref_url = "https://api.crossref.org/works"

    def __init__(
        self,
        *,
        http_get: HTTPGetFn | None = None,
        openalex_email: str | None = None,
        openalex_api_key: str | None = None,
        crossref_mailto: str | None = None,
        timeout_s: float = 15.0,
    ) -> None:
        self._http_get = http_get or default_http_get
        self._openalex_email = openalex_email or os.environ.get("OPENALEX_EMAIL")
        self._openalex_api_key = openalex_api_key or os.environ.get("OPENALEX_API_KEY")
        self._crossref_mailto = crossref_mailto or os.environ.get("CROSSREF_MAILTO")
        self._timeout_s = timeout_s

    def verify_doi_crossref(self, doi: str | None) -> bool:
        norm = normalize_doi(doi)
        if not norm:
            return False
        headers = {"User-Agent": f"ResearchGrid/0.1 (mailto:{self._crossref_mailto or 'unspecified'})"}
        try:
            status, body = self._http_get(f"{self.crossref_url}/{norm}", headers, {}, self._timeout_s)
        except LiteratureAPIError:
            return False
        return status == 200 and isinstance(body, dict) and bool(body.get("message"))

    def search_papers(
        self,
        query: str,
        *,
        max_results: int = 8,
        verify_dois: bool = True,
    ) -> list[PaperRecord]:
        cleaned_query = query.strip()
        if not cleaned_query:
            return []

        params: dict[str, Any] = {
            "search": cleaned_query,
            "per-page": max(1, min(max_results, 25)),
        }
        if self._openalex_email:
            params["mailto"] = self._openalex_email
        if self._openalex_api_key:
            params["api_key"] = self._openalex_api_key.strip()
        headers = {"User-Agent": "ResearchGrid/0.1"}

        status, data = self._http_get(self.openalex_url, headers, params, self._timeout_s)
        if status == 429:
            raise LiteratureAPIError("OpenAlex rate limit reached (HTTP 429).")
        if status >= 400:
            raise LiteratureAPIError(f"OpenAlex search failed (HTTP {status}).")

        items = data.get("results") or []
        papers: list[PaperRecord] = []
        for item in items:
            if not isinstance(item, dict):
                continue
            title = (item.get("title") or "").strip()
            if not title:
                continue
            authorships = item.get("authorships") or []
            authors = [
                a["author"]["display_name"]
                for a in authorships
                if isinstance(a, dict)
                and isinstance(a.get("author"), dict)
                and a["author"].get("display_name")
            ]
            norm_doi = normalize_doi(item.get("doi"))
            is_verified = self.verify_doi_crossref(norm_doi) if (verify_dois and norm_doi) else False
            year = item.get("publication_year")
            abstract = _reconstruct_abstract(item.get("abstract_inverted_index"))
            url = item.get("id") or (f"https://doi.org/{norm_doi}" if norm_doi else None)

            papers.append(
                PaperRecord(
                    title=title,
                    authors=authors,
                    publication_year=int(year) if isinstance(year, int) else None,
                    doi=norm_doi,
                    url=url,
                    abstract=abstract,
                    provider="openalex",
                    is_doi_verified=is_verified,
                    is_full_text=False,  # Metadata/abstract only per rules.md Section 1
                )
            )

        return deduplicate_papers(papers)
