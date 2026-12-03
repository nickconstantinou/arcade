import json
import os
from pathlib import Path
import re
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

    def test_caddy_static_rules_match_public_files(self):
        caddy = (Path(server.ROOT) / 'ops' / 'Caddyfile').read_text()
        static = set(re.search(r'@static \{.*?path ([^\n]+)', caddy, re.S)[1].split())
        code = set(re.search(r'@code \{.*?path ([^\n]+)', caddy, re.S)[1].split())
        public = Path(server.PUBLIC)
        for file in public.rglob('*'):
            if not file.is_file() or not file.suffix:
                continue
            path = '/' + file.relative_to(public).as_posix()
            pattern = '*' + file.suffix
            with self.subTest(path=path):
                # HTML must reach Python for its social preview tags.
                self.assertEqual(pattern in static, file.suffix != '.html')
                if file.suffix != '.html':
                    no_cache = pattern in code and not path.startswith('/vendor/')
                    self.assertEqual(no_cache, path in server.NO_CACHE_PATHS)
