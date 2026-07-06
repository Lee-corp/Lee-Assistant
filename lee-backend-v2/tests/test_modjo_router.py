import pytest
from fastapi.testclient import TestClient
from fastapi import FastAPI
from unittest.mock import patch, AsyncMock, MagicMock
from lee_backend_v2.routers.modjo import router, verify_webhook_secret

app = FastAPI()
app.include_router(router)
client = TestClient(app)

def test_verify_webhook_secret_success():
    with patch("lee_backend_v2.routers.modjo.os.getenv", return_value="my_secret"):
        # The verify function should return the secret if it matches
        assert verify_webhook_secret("my_secret") == "my_secret"

def test_verify_webhook_secret_failure():
    from fastapi import HTTPException
    with patch("lee_backend_v2.routers.modjo.os.getenv", return_value="my_secret"):
        with pytest.raises(HTTPException) as exc:
            verify_webhook_secret("wrong_secret")
        assert exc.value.status_code == 401
        
        with pytest.raises(HTTPException):
            verify_webhook_secret(None)

@patch("lee_backend_v2.routers.modjo.get_modjo_sync_service")
@patch("lee_backend_v2.routers.modjo.get_db_transaction_session")
def test_modjo_webhook_success(mock_db_session, mock_get_sync_service):
    # Mock sync service
    mock_sync_service = AsyncMock()
    mock_sync_service.get_call.return_value = {"dealId": "456"}
    mock_sync_service.get_call_summaries.return_value = [{"answer": "Call summary text"}]
    mock_get_sync_service.return_value = mock_sync_service
    
    # Mock DB transaction session
    mock_session = AsyncMock()
    mock_session.add = MagicMock()
    mock_db_session.return_value.__aenter__.return_value = mock_session
    
    # Mock DB queries
    mock_opp = MagicMock()
    mock_opp.id = "opp_123"
    
    mock_user_opp = MagicMock()
    
    # Session.execute returns results for both opportunity and user_opp queries
    mock_result_1 = MagicMock()
    mock_result_1.scalar_one_or_none.return_value = mock_opp
    
    mock_result_2 = MagicMock()
    mock_result_2.scalars.return_value.all.return_value = [mock_user_opp]
    
    mock_session.execute.side_effect = [mock_result_1, mock_result_2]

    with patch("lee_backend_v2.routers.modjo.os.getenv", return_value="test_secret"):
        response = client.post(
            "/modjo/webhook",
            json={"event": "call_summarized", "data": {"callId": 123}},
            headers={"x-webhook-secret": "test_secret"}
        )
        
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}
        
        mock_sync_service.get_call.assert_called_once_with(123)
        mock_sync_service.get_call_summaries.assert_called_once_with(123)
        mock_session.add.assert_called_once()
        
@patch("lee_backend_v2.routers.modjo.get_modjo_sync_service")
def test_modjo_webhook_missing_deal(mock_get_sync_service):
    mock_sync_service = AsyncMock()
    mock_sync_service.get_call.return_value = {"dealId": None}
    mock_get_sync_service.return_value = mock_sync_service

    with patch("lee_backend_v2.routers.modjo.os.getenv", return_value="test_secret"):
        response = client.post(
            "/modjo/webhook",
            json={"event": "call_summarized", "data": {"callId": 123}},
            headers={"x-webhook-secret": "test_secret"}
        )
        
        assert response.status_code == 200
        assert response.json() == {"status": "ok", "detail": "Call not linked to a deal"}

def test_modjo_webhook_unauthorized():
    with patch("lee_backend_v2.routers.modjo.os.getenv", return_value="test_secret"):
        response = client.post(
            "/modjo/webhook",
            json={"event": "call_summarized", "data": {"callId": 123}},
            headers={"x-webhook-secret": "wrong_secret"}
        )
        
        assert response.status_code == 401
