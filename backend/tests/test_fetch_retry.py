from types import SimpleNamespace

import pytest

from app.services import recipe_extractor
from app.services.recipe_extractor import PageFetchError, _fetch_html


class DummyHTTPError(Exception):
    def __init__(self, status_code: int):
        self.response = SimpleNamespace(status_code=status_code)
        super().__init__(f"HTTP Error {status_code}")


@pytest.fixture
def recorded_sleeps(monkeypatch):
    sleeps: list[float] = []

    async def fake_sleep(delay: float):
        sleeps.append(delay)

    monkeypatch.setattr(recipe_extractor.asyncio, "sleep", fake_sleep)
    return sleeps


async def test_fetch_html_retries_transient_403_then_succeeds(monkeypatch, recorded_sleeps):
    calls = {"count": 0}

    async def fake_fetch_once(url, headers):
        calls["count"] += 1
        if calls["count"] < 3:
            raise DummyHTTPError(403)
        return "<html>recipe</html>"

    monkeypatch.setattr(recipe_extractor, "_fetch_html_once", fake_fetch_once)

    html = await _fetch_html("https://example.com/recipe")

    assert html == "<html>recipe</html>"
    assert calls["count"] == 3
    assert recorded_sleeps == [1.0, 2.0]


async def test_fetch_html_raises_informative_error_after_three_attempts(monkeypatch, recorded_sleeps):
    calls = {"count": 0}

    async def fake_fetch_once(url, headers):
        calls["count"] += 1
        raise DummyHTTPError(403)

    monkeypatch.setattr(recipe_extractor, "_fetch_html_once", fake_fetch_once)

    with pytest.raises(PageFetchError) as exc_info:
        await _fetch_html("https://example.com/recipe")

    err = exc_info.value
    assert calls["count"] == 3
    assert recorded_sleeps == [1.0, 2.0]
    assert err.attempts == 3
    assert err.status_code == 403
    assert "blocked" in err.user_detail
    assert "after 3 attempts" in err.user_detail


async def test_fetch_html_does_not_retry_non_retryable_404(monkeypatch, recorded_sleeps):
    calls = {"count": 0}

    async def fake_fetch_once(url, headers):
        calls["count"] += 1
        raise DummyHTTPError(404)

    monkeypatch.setattr(recipe_extractor, "_fetch_html_once", fake_fetch_once)

    with pytest.raises(PageFetchError) as exc_info:
        await _fetch_html("https://example.com/missing")

    assert calls["count"] == 1
    assert recorded_sleeps == []
    assert exc_info.value.attempts == 1
    assert exc_info.value.status_code == 404


async def test_fetch_html_retries_network_errors(monkeypatch, recorded_sleeps):
    calls = {"count": 0}

    async def fake_fetch_once(url, headers):
        calls["count"] += 1
        raise TimeoutError("timed out")

    monkeypatch.setattr(recipe_extractor, "_fetch_html_once", fake_fetch_once)

    with pytest.raises(PageFetchError) as exc_info:
        await _fetch_html("https://example.com/slow")

    assert calls["count"] == 3
    assert exc_info.value.status_code is None
    assert recorded_sleeps == [1.0, 2.0]
