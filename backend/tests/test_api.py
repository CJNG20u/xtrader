from __future__ import annotations


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["killSwitch"] is True
    assert body["connected"] is False


def test_account_summary_uses_virtual_cap(client):
    response = client.get("/api/account/summary")
    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "synthetic"
    assert body["virtualBankrollCap"] == 1000
    assert body["balance"] == 100000
    assert body["effectiveBalance"] == 1000
    assert body["effectiveMarginAvailable"] <= 1000
    assert body["maxNextTradeUnits"] > 0
    assert "EUR_USD" in body["maxUnitsByInstrument"]


def test_positions(client):
    response = client.get("/api/account/positions")
    assert response.status_code == 200
    positions = response.json()
    assert len(positions) >= 1
    assert positions[0]["instrument"] == "EUR_USD"


def test_trade_preview(client):
    response = client.post(
        "/api/trade/preview",
        json={
            "instrument": "EUR_USD",
            "direction": "buy",
            "riskPercent": 1,
            "stopLossPips": 20,
            "takeProfitPips": 40,
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["valid"] is True
    assert body["recommendedUnits"] > 0
    assert body["requiredMargin"] <= body["marginAvailable"]
    assert body["dollarRisk"] <= 10.01
    assert body["stopLossPrice"] < body["entryPrice"] < body["takeProfitPrice"]


def test_settings_token_is_not_exposed(client):
    response = client.put(
        "/api/settings",
        json={"riskPercent": 0.75, "dailyMaxDrawdownPct": 2.5},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["riskPercent"] == 0.75
    assert body["dailyMaxDrawdownPct"] == 2.5
    assert "accessToken" not in body
    assert body["tokenConfigured"] is False


def test_virtual_cap_update_and_reset(client):
    response = client.post("/api/bankroll/cap", json={"cap": 500, "resetBaseline": True})
    assert response.status_code == 200
    body = response.json()
    assert body["virtualBankrollCap"] == 500
    assert body["effectiveBalance"] == 500

    reset = client.post("/api/practice/reset")
    assert reset.status_code == 200
    reset_body = reset.json()
    assert reset_body["ok"] is True
    assert reset_body["cap"] == 500
    assert reset_body["account"]["effectiveBalance"] == 500

    restored = client.post("/api/bankroll/cap", json={"cap": 1000, "resetBaseline": True})
    assert restored.status_code == 200
    assert restored.json()["effectiveBalance"] == 1000


def test_bot_configs_and_kill_switch(client):
    configs = client.get("/api/bot/configs")
    assert configs.status_code == 200
    assert len(configs.json()) == 3

    config_id = configs.json()[0]["id"]
    updated = client.put(
        f"/api/bot/configs/{config_id}",
        json={"enabled": True, "riskPercent": 0.5},
    )
    assert updated.status_code == 200
    assert updated.json()["enabled"] is True
    assert updated.json()["riskPercent"] == 0.5

    kill = client.post("/api/bot/kill-switch", json={"enabled": True})
    assert kill.status_code == 200
    assert kill.json()["killSwitch"] is True

    status = client.get("/api/bot/status")
    assert status.status_code == 200
    assert status.json()["guardrails"]["maxRiskPercent"] >= 0.5


def test_bot_start_does_not_disarm_kill_switch(client):
    assert client.post("/api/bot/kill-switch", json={"enabled": True}).status_code == 200
    started = client.post("/api/bot/start")
    assert started.status_code == 200
    assert started.json()["killSwitch"] is True
    assert client.post("/api/bot/stop").status_code == 200


def test_backtest_runs_on_synthetic_cache(client):
    response = client.post(
        "/api/backtest/run",
        json={
            "strategy": "session_breakout",
            "instrument": "EUR_USD",
            "granularity": "M15",
            "startingBalance": 5000,
            "riskPercent": 1,
            "session": "london_open",
            "atrStopMultiplier": 1.5,
            "atrTakeProfitMultiplier": 2,
            "spreadPips": 1,
            "splitRatio": 0.7,
            "useCache": True,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["bars"] >= 350
    assert len(body["equityCurve"]) > 10
    assert body["inSample"]["bars"] > body["outOfSample"]["bars"]
    assert body["inSample"]["startingBalance"] > 4000
    assert body["dataSource"] in {"synthetic", "oanda", "csv", "sqlite", "parquet"}

    cache = client.get("/api/cache/status")
    assert cache.status_code == 200
    entries = cache.json()["entries"]
    eur = next(e for e in entries if e["instrument"] == "EUR_USD" and e["granularity"] == "M15")
    assert eur["rows"] >= 350


def test_audit_log(client):
    response = client.get("/api/audit?limit=50")
    assert response.status_code == 200
    events = response.json()
    assert any(e["category"] == "bankroll" for e in events)
    assert any(e["category"] == "guardrail" for e in events)
