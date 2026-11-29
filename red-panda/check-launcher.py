"""Development checks. Does not stop any running server or change its marker."""
import contextlib
import errno
import importlib.util
import io
import os
from pathlib import Path
import subprocess
import sys
import urllib.request
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('panda_server', ROOT / 'server.py')
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)


class FakeServer:
    def __init__(self, address, handler):
        assert address == ('127.0.0.1', 8000)
        assert handler.keywords['directory'] == str(ROOT.parent)
        self.server_port = 18371

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def serve_forever(self):
        raise KeyboardInterrupt


def main():
    opened = []
    markers = []
    with patch.object(server, 'GameServer', FakeServer), patch.object(server, 'write_port_file', lambda p, n: markers.append(n)), patch.object(server.webbrowser, 'open', lambda u: opened.append(u) or True), patch.object(sys, 'argv', ['server.py']):
        assert server.main() == 0
    assert opened == ['http://127.0.0.1:18371/red-panda/']
    assert markers == [18371]
    with patch.object(server, 'GameServer', FakeServer), patch.object(server, 'write_port_file'), patch.object(server.webbrowser, 'open') as browser, patch.object(sys, 'argv', ['server.py', '--no-browser']):
        assert server.main() == 0
        browser.assert_not_called()
    with patch.object(server, 'GameServer', side_effect=OSError(errno.EADDRINUSE, 'busy')), contextlib.redirect_stdout(io.StringIO()) as out:
        assert server.main() == 1
    assert '8000' in out.getvalue() and 'занят' in out.getvalue()
    if os.name == 'nt':
        system_dir = Path(os.environ['SYSTEMROOT']) / 'System32'
        env = os.environ.copy()
        env['PATH'] = str(system_dir)
        for launcher in [ROOT / 'Play.cmd', ROOT.parent / 'Play Panda.cmd']:
            result = subprocess.run([str(system_dir / 'cmd.exe'), '/d', '/c', str(launcher)], input='\n', text=True, capture_output=True, env=env, cwd=ROOT, timeout=10)
            assert result.returncode == 1, result.stdout
            assert 'Python 3 was not found' in result.stdout, result.stdout
    if '--http' in sys.argv:
        for name in ['index.html', 'style.css', 'rules.js', 'game.js', 'lib/phaser.min.js']:
            with urllib.request.urlopen('http://127.0.0.1:8000/red-panda/' + name, timeout=4) as response:
                assert response.status == 200 and len(response.read()) > 100
        # Launch the real .cmd while the known development server owns port 8000.
        result = subprocess.run(['cmd.exe', '/d', '/c', str(ROOT.parent / 'Play Panda.cmd')], input=b'\n', capture_output=True, timeout=15)
        output = result.stdout.decode('utf-8', errors='replace')
        assert '8000' in output and 'The game could not start' in output, output
    print('PASS: launch route, browser-open call, no-browser mode, graceful stop, busy-port error, missing-Python branch in both launchers' + (', live HTTP assets and real launcher with occupied port' if '--http' in sys.argv else ''))


if __name__ == '__main__':
    main()

