#!/usr/bin/env python3
"""
FileShare Server - HTTP server for file transfer
Run: python3 server.py
Then share the local IP address with the sending device
"""

import http.server
import socketserver
import os
import json
from urllib.parse import urlparse

PORT = 8080

class FileShareHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/get-ip':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            ip = self.client_address[0]
            self.wfile.write(json.dumps({'ip': ip}).encode())
        elif self.path == '/':
            self.send_response(200)
            self.send_header('Content-type', 'text/html')
            self.end_headers()
            with open('index.html', 'rb') as f:
                self.wfile.write(f.read())
        else:
            super().do_GET()

    def log_message(self, format, *args):
        print(f"[{self.log_date_time_string()}] {format % args}")

if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))

    with socketserver.TCPServer(("", PORT), FileShareHandler) as httpd:
        print(f"FileShare Server running at http://localhost:{PORT}")
        print(f"Share your local IP with devices on the same WiFi network")
        print(f"Press Ctrl+C to stop")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer stopped")