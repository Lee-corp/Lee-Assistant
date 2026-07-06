import pytest
import os
import json
import tempfile
from unittest.mock import patch
from lee_backend_v2.services.modjo_config import ModjoConfigService

def test_load_keys_success():
    with tempfile.NamedTemporaryFile(mode='w', delete=False) as tf:
        json.dump({"org123": "secret_key_456"}, tf)
        temp_path = tf.name

    try:
        service = ModjoConfigService(secrets_path=temp_path)
        assert service.get_api_key("org123") == "secret_key_456"
        assert service.get_api_key("nonexistent") is None
    finally:
        os.remove(temp_path)

def test_load_keys_file_not_found():
    service = ModjoConfigService(secrets_path="/tmp/definitely_does_not_exist_modjo_keys.json")
    assert service.get_api_key("org123") is None

def test_get_api_key_reloads():
    with tempfile.NamedTemporaryFile(mode='w', delete=False) as tf:
        json.dump({"org123": "initial_key"}, tf)
        temp_path = tf.name

    try:
        service = ModjoConfigService(secrets_path=temp_path)
        assert service.get_api_key("org123") == "initial_key"
        
        # Modify the file
        with open(temp_path, "w") as f:
            json.dump({"org123": "new_key"}, f)
            
        assert service.get_api_key("org123") == "new_key"
    finally:
        os.remove(temp_path)
