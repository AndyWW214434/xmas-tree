# Static file server for this folder, only on this computer (127.0.0.1), with the right
# types for .mjs / .wasm on every Python 3 version. Used by start-mac.command.
import http.server, socketserver, sys, functools
root, port = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 8765
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
        '.mjs': 'text/javascript', '.js': 'text/javascript', '.wasm': 'application/wasm',
        '.task': 'application/octet-stream', '.html': 'text/html; charset=utf-8'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache'); super().end_headers()
    def log_message(self, *a): pass
class S(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = False  # a port already in use means: try the next one
for p in range(port, port + 11):
    try: srv = S(('127.0.0.1', p), functools.partial(H, directory=root)); break
    except OSError: srv = None
if not srv: sys.exit('8765-8775 端口都被占用了')
print(f'URL http://127.0.0.1:{srv.server_address[1]}/', flush=True)
srv.serve_forever()
