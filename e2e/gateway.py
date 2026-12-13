"""A real same-origin server and a loopback-only model for browser integration tests."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import threading
import uvicorn
from server.app import create_app


class Model(BaseHTTPRequestHandler):
    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers['content-length'])))
        prompt = data['messages'][-1]['content']
        if (self.path != '/v1/chat/completions' or data['model'] != 'studio-test'
                or 'домик' not in prompt or 'Личное' in prompt or self.headers.get('authorization')):
            self.send_error(400)
            return
        text = 'Однажды на полянке вырос домик. У него были крылья!'
        self.send_response(200)
        self.send_header('Content-Type','application/json')
        self.end_headers()
        self.wfile.write(json.dumps({'choices':[{'message':{'content':text}}]}).encode())


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),Model) as server:
        thread = threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            api = create_app(dict(ZHIVINKA_ACCESS_TOKEN='browser-test-only',
                                  COMPAT_BASE_URL=f'http://127.0.0.1:{server.server_port}/v1',
                                  COMPAT_MODEL='studio-test'))
            uvicorn.run(api,host='127.0.0.1',port=48269,log_level='error')
        finally:
            server.shutdown()
            thread.join()
