import json
import os
from pathlib import Path
import subprocess
import sys
import unittest

import server


class DeploymentTests(unittest.TestCase):
    def test_environment_selects_private_storage_and_public_origin(self):
        env = dict(os.environ, DATA_DIR='/var/lib/arcade',
                   PUBLIC_ORIGIN='https://arcade.constantinou.net/')
        result = subprocess.check_output(
            [sys.executable, '-c',
             'import json,server; print(json.dumps([server.DATA_DIR,server.PUBLIC_ORIGIN]))'],
            cwd=Path(server.__file__).parent, env=env, text=True)
        self.assertEqual(json.loads(result),
                         ['/var/lib/arcade', 'https://arcade.constantinou.net'])

    def test_forwarded_ip_requires_loopback_proxy(self):
        handler = object.__new__(server.Handler)
        handler.headers = {'X-Forwarded-For': '198.51.100.1, 203.0.113.2'}
        handler.client_address = ('127.0.0.1', 1234)
        self.assertEqual(handler.client_ip(), '203.0.113.2')
        handler.client_address = ('198.51.100.9', 1234)
        self.assertEqual(handler.client_ip(), '198.51.100.9')
        handler.headers = {}
        self.assertEqual(handler.client_ip(), '198.51.100.9')
