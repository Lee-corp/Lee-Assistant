import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from lee_backend_v2.services.modjo_sync import ModjoSyncService

@pytest.fixture
def sync_service():
    # Mock the config service to return a dummy API key
    with patch("lee_backend_v2.services.modjo_config.modjo_config_service.get_api_key", return_value="dummy_key"):
        yield ModjoSyncService("org123")

@pytest.mark.asyncio
@patch("lee_backend_v2.services.modjo_sync.httpx.AsyncClient")
async def test_list_users(mock_client_class, sync_service):
    mock_client = AsyncMock()
    mock_response = MagicMock()
    mock_response.json.return_value = {"data": [{"id": 1, "email": "test@example.com"}]}
    mock_response.raise_for_status = MagicMock()
    mock_client.request.return_value = mock_response
    
    mock_client_class.return_value.__aenter__.return_value = mock_client
    
    users = await sync_service.list_users()
    assert len(users) == 1
    assert users[0]["email"] == "test@example.com"
    mock_client.request.assert_called_once()

@pytest.mark.asyncio
@patch("lee_backend_v2.services.modjo_sync.httpx.AsyncClient")
async def test_list_users_with_email_filter(mock_client_class, sync_service):
    mock_client = AsyncMock()
    mock_response = MagicMock()
    mock_response.json.return_value = {"data": [
        {"id": 1, "email": "test@example.com"},
        {"id": 2, "email": "other@example.com"}
    ]}
    mock_response.raise_for_status = MagicMock()
    mock_client.request.return_value = mock_response
    
    mock_client_class.return_value.__aenter__.return_value = mock_client
    
    users = await sync_service.list_users(email="test@example.com")
    assert len(users) == 1
    assert users[0]["id"] == 1

@pytest.mark.asyncio
@patch("lee_backend_v2.services.modjo_sync.httpx.AsyncClient")
async def test_get_call_summaries(mock_client_class, sync_service):
    mock_client = AsyncMock()
    mock_response = MagicMock()
    mock_response.json.return_value = {"data": [{"answer": "Summary text"}]}
    mock_response.raise_for_status = MagicMock()
    mock_client.request.return_value = mock_response
    
    mock_client_class.return_value.__aenter__.return_value = mock_client
    
    summaries = await sync_service.get_call_summaries(123)
    assert len(summaries) == 1
    assert summaries[0]["answer"] == "Summary text"
    
@pytest.mark.asyncio
@patch("lee_backend_v2.services.modjo_sync.httpx.AsyncClient")
async def test_get_call(mock_client_class, sync_service):
    mock_client = AsyncMock()
    mock_response = MagicMock()
    mock_response.json.return_value = {"id": 123, "dealId": 456}
    mock_response.raise_for_status = MagicMock()
    mock_client.request.return_value = mock_response
    
    mock_client_class.return_value.__aenter__.return_value = mock_client
    
    call = await sync_service.get_call(123)
    assert call["dealId"] == 456

@pytest.mark.asyncio
@patch("lee_backend_v2.services.modjo_sync.get_db_transaction_session")
async def test_run_account_creation_sync(mock_db_session, sync_service):
    # Mock Modjo users fetch
    with patch.object(sync_service, 'list_users', return_value=[{"id": 999, "email": "test@example.com"}]) as mock_list_users:
        
        # Mock DB session
        mock_session = AsyncMock()
        mock_db_session.return_value.__aenter__.return_value = mock_session
        
        # Mock DB user
        mock_user = MagicMock()
        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = mock_user
        mock_session.execute.return_value = mock_result
        
        await sync_service.run_account_creation_sync("user_uuid_1", "test@example.com")
        
        mock_list_users.assert_called_once_with(email="test@example.com")
        mock_session.execute.assert_called_once()
        assert mock_user.modjo_account_id == "999"
