"""Development checks only. No packages required; does not stop existing servers."""
import contextlib
import importlib.util
import io
import os
from pathlib import Path
import subprocess
import sys
import threading
import urllib.request
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('logic_server', ROOT / 'server.py')
server_module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server_module)


def launch_checks():
    original_port_file = ROOT / '.server-port'
    previous = original_port_file.read_bytes() if original_port_file.exists() else None
    real_server = server_module.GameServer
    seen = []

    class OneRequestServer(real_server):
        def __init__(self, address, handler):
            super().__init__(('127.0.0.1', 0), handler)

        def serve_forever(self):
            assert original_port_file.read_text() == str(self.server_port)
            failures = []

            def request():
                try:
                    with urllib.request.urlopen(f'http://127.0.0.1:{self.server_port}/', timeout=4) as response:
                        assert 'Остров логики' in response.read().decode('utf-8')
                except Exception as error:
                    failures.append(error)

            thread = threading.Thread(target=request)
            thread.start()
            self.timeout = 5
            self.handle_request()
            thread.join(timeout=6)
            assert not thread.is_alive() and not failures, failures

    try:
        with patch.object(server_module, 'GameServer', OneRequestServer), patch.object(server_module.webbrowser, 'open', lambda url: seen.append(url) or True), patch.object(sys, 'argv', ['server.py']):
            assert server_module.main() == 0
        assert seen and seen[0].startswith('http://127.0.0.1:')
        assert not original_port_file.exists()

        # Windows exposes winerror=10048 separately; errno is platform-specific.
        error = OSError('busy')
        error.winerror = 10048
        with patch.object(server_module, 'GameServer', side_effect=error), contextlib.redirect_stdout(io.StringIO()) as output:
            assert server_module.main() == 1
        assert '8000' in output.getvalue() and 'занят' in output.getvalue()

        if os.name == 'nt':
            env = os.environ.copy()
            system_dir = Path(os.environ.get('SYSTEMROOT', r'C:\Windows')) / 'System32'
            env['PATH'] = str(system_dir)
            result = subprocess.run([str(system_dir / 'cmd.exe'), '/d', '/c', str(ROOT / 'Play.cmd')], input='\n', text=True, capture_output=True, env=env, cwd=ROOT, timeout=10)
            assert result.returncode == 1, result.stdout
            assert 'Python 3 was not found' in result.stdout, result.stdout
        print('PASS: HTTP game, browser address, port marker cleanup, busy-port message, missing-Python launcher branch')
    finally:
        if previous is not None:
            original_port_file.write_bytes(previous)
        elif original_port_file.exists():
            original_port_file.unlink()


if __name__ == '__main__':
    launch_checks()
