"""Локальный сервер Hidden Temple (PixiJS). Нужен только стандартный Python 3."""
import errno
import functools
import hashlib
import http.server
import json
import sys
import urllib.request
import webbrowser
from pathlib import Path

DEFAULT_PORT = 8000


def project_fingerprint(directory):
    return hashlib.sha256(str(Path(directory).resolve()).casefold().encode('utf-8')).hexdigest()


class GameServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = False
    daemon_threads = True
    # Стандартная очередь в 5 соединений переполняется, когда браузер параллельно грузит
    # десятки файлов игры на загруженном компьютере: Windows отклоняет лишние соединения,
    # и часть ресурсов не загружается. Запас очереди убирает эти отказы.
    request_queue_size = 128

    def handle_error(self, request, client_address):
        # Браузер закрыл соединение посреди передачи (обновление страницы, закрытая вкладка) —
        # это не ошибка игры, длинный текст ошибки в окне сервера не нужен.
        if isinstance(sys.exc_info()[1], (ConnectionAbortedError, ConnectionResetError, BrokenPipeError)):
            return
        super().handle_error(request, client_address)


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    """Отдаёт файлы игры без кэша, чтобы после правок браузер брал свежую версию."""

    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript',
        '.json': 'application/json',
        '.atlas': 'text/plain',
        '.mp3': 'audio/mpeg',
    }

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Hidden-Temple-Root', project_fingerprint(self.directory))
        super().end_headers()

    def log_message(self, format, *args):
        pass


def read_port():
    if '--port' in sys.argv:
        try:
            return int(sys.argv[sys.argv.index('--port') + 1])
        except (IndexError, ValueError):
            pass
    return DEFAULT_PORT


def read_open_path():
    """--open editor/ открывает в браузере не игру, а другую страницу проекта (Editor.cmd)."""
    if '--open' in sys.argv:
        try:
            value = sys.argv[sys.argv.index('--open') + 1].lstrip('/')
            if '..' not in value and '://' not in value:
                return value
        except IndexError:
            pass
    return ''


def our_server_running(port, directory=None):
    """Проверяем именно эту папку игры, а не любую старую копию Hidden Temple."""
    directory = Path(directory or __file__).resolve()
    if directory.is_file():
        directory = directory.parent
    try:
        with urllib.request.urlopen(f'http://127.0.0.1:{port}/data/level.json', timeout=2) as response:
            served = json.load(response)
            root = response.headers.get('X-Hidden-Temple-Root')
        if not str(served.get('id', '')).startswith('hidden-temple'):
            return False
        if root:
            return root == project_fingerprint(directory)
        # Совместимость с уже работающим сервером старой версии без заголовка.
        # Одного id недостаточно: другие копии игры имеют такой же префикс.
        local = json.loads((directory / 'data' / 'level.json').read_text(encoding='utf-8'))
        if served != local:
            return False
        with urllib.request.urlopen(f'http://127.0.0.1:{port}/src/game.js', timeout=2) as response:
            return response.read() == (directory / 'src' / 'game.js').read_bytes()
    except Exception:
        return False


def running_project_port(port, directory):
    if our_server_running(port, directory):
        return port
    try:
        saved = int((directory / '.server-port').read_text(encoding='ascii').strip())
        if 0 < saved < 65536 and saved != port and our_server_running(saved, directory):
            return saved
    except (ValueError, OSError):
        pass
    return None


def main():
    directory = Path(__file__).resolve().parent
    port_file = directory / '.server-port'
    handler = functools.partial(NoCacheHandler, directory=str(directory))
    port = read_port()
    try:
        with GameServer(('127.0.0.1', port), handler) as server:
            port = server.server_port
            port_file.write_text(str(port), encoding='ascii')
            try:
                address = f'http://127.0.0.1:{port}/' + read_open_path()
                print(f'Hidden Temple запущена: {address}', flush=True)
                print('Оставьте это окно открытым во время игры. Чтобы остановить игру, закройте окно.', flush=True)
                if '--no-browser' not in sys.argv:
                    if not webbrowser.open(address):
                        print('Не удалось открыть браузер автоматически. Откройте адрес выше вручную.', flush=True)
                server.serve_forever()
            finally:
                try:
                    if port_file.read_text(encoding='ascii').strip() == str(port):
                        port_file.unlink()
                except (FileNotFoundError, OSError):
                    pass
    except KeyboardInterrupt:
        print('\nИгра остановлена.', flush=True)
    except OSError as error:
        if error.errno == errno.EADDRINUSE or getattr(error, 'winerror', None) == 10048:
            existing_port = running_project_port(port, directory)
            if existing_port is not None:
                # Окно Hidden Temple уже открыто (Play.cmd или Editor.cmd): открываем страницу через него.
                address = f'http://127.0.0.1:{existing_port}/' + read_open_path()
                print(f'Hidden Temple уже запущена в другом окне: {address}', flush=True)
                if '--no-browser' not in sys.argv and not webbrowser.open(address):
                    print('Не удалось открыть браузер автоматически. Откройте адрес выше вручную.', flush=True)
                return 0
            print(f'Порт {port} уже занят другой игрой или другой копией Hidden Temple.', flush=True)
            print(f'Эта папка игры: {directory}', flush=True)
            print('Закройте окно старого сервера и запустите Play.cmd из этой папки снова.', flush=True)
        else:
            print(f'Не удалось запустить сервер: {error}', flush=True)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
