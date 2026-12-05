import http.server
import sys
class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128
handler = lambda *a, **kw: http.server.SimpleHTTPRequestHandler(*a, directory=sys.argv[1], **kw)
server = Server(('127.0.0.1', 0), handler)
print(server.server_port, flush=True)
server.serve_forever()
