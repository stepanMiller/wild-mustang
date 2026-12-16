"""Serve only the standalone game. Python 3.8+, no packages or API key."""
import argparse
import ipaddress
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import socket
import subprocess
import sys
from urllib.parse import urlsplit
import webbrowser

ROUTE = '/wild-mustang/'
FILE = Path(__file__).resolve().with_name('Wild-Mustang.html')
LOCAL = tuple(map(ipaddress.ip_network, ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16')))

def private(address):
    try:
        return any(ipaddress.IPv4Address(address) in net for net in LOCAL)
    except ValueError:
        return False

def addresses():
    options = []
    try:
        options.extend(socket.gethostbyname_ex(socket.gethostname())[2])
    except OSError:
        pass
    if sys.platform == 'darwin':
        commands = [['/usr/sbin/ipconfig', 'getifaddr', 'en' + str(n)] for n in range(4)]
    elif sys.platform.startswith('linux'):
        commands = [['hostname', '-I']]
    else:
        commands = []
    for command in commands:
        try:
            options.extend(subprocess.check_output(command, stderr=subprocess.DEVNULL,
                                                    timeout=2, text=True).split())
        except (OSError, subprocess.SubprocessError):
            pass
    return list(dict.fromkeys(a for a in options if private(a)))

class Game(BaseHTTPRequestHandler):
    def do_HEAD(self):
        if self.client_address[0]!='127.0.0.1' and not private(self.client_address[0]):
            return self.send_error(403)
        if urlsplit(self.path).path not in (ROUTE, ROUTE.rstrip('/'), ROUTE+'index.html'):
            return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(self.server.game)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.end_headers()
        if self.command == 'GET':
            self.wfile.write(self.server.game)
    do_GET = do_HEAD

    def log_message(self, *args):
        pass

def main():
    parser = argparse.ArgumentParser(description='Ветер прерий')
    parser.add_argument('--wifi', action='store_true', help='Доступ с iPad в той же домашней сети')
    parser.add_argument('--ip', help='Частный IPv4-адрес компьютера в сети Wi-Fi')
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--open', action='store_true', help='Открыть браузер на компьютере')
    args = parser.parse_args()
    host = '127.0.0.1'
    if args.wifi or args.ip:
        candidates = [args.ip] if args.ip else addresses()
        if not candidates or not private(candidates[0]):
            parser.error('Нужен адрес компьютера в домашней сети. Укажите его через --ip.')
        if len(candidates)>1:
            parser.error('Выберите адрес Wi-Fi с помощью --ip из списка ' + ', '.join(candidates))
        host = candidates[0]
    if not FILE.is_file() or FILE.is_symlink():
        parser.error('Распакуйте архив целиком. Рядом с launch.py нужен Wild-Mustang.html.')
    with ThreadingHTTPServer((host, args.port), Game) as server:
        server.game = FILE.read_bytes()
        url = 'http://%s:%d%s' % (host, server.server_port, ROUTE)
        print(url, flush=True)
        print('Оставьте окно открытым во время игры. Для остановки нажмите Ctrl+C.', flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__ == '__main__':
    main()
