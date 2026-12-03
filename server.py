#!/usr/bin/env python3
"""
FileShare Server - Simple HTTP server for file transfer
Run: python3 server.py
Then share your local IP with devices on the same WiFi network
"""

import http.server
import socketserver
import os
import json
import cgi
from urllib.parse import urlparse, parse_qs

PORT = 8080
UPLOAD_DIR = "received_files"

# Create upload directory
if not os.path.exists(UPLOAD_DIR):
    os.makedirs(UPLOAD_DIR)

class FileShareHandler(http.server.BaseHTTPRequestHandler):

    def do_GET(self):
        parsed_path = urlparse(self.path)

        if parsed_path.path == '/':
            self.send_response(200)
            self.send_header('Content-type', 'text/html')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            with open('index.html', 'rb') as f:
                self.wfile.write(f.read())

        elif parsed_path.path == '/get-ip':
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            ip = self.client_address[0]
            self.wfile.write(json.dumps({'ip': ip, 'port': PORT}).encode())

        elif parsed_path.path == '/files':
            # List received files
            files = []
            if os.path.exists(UPLOAD_DIR):
                for f in os.listdir(UPLOAD_DIR):
                    fpath = os.path.join(UPLOAD_DIR, f)
                    files.append({'name': f, 'size': os.path.getsize(fpath)})
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps({'files': files}).encode())

        elif parsed_path.path.startswith('/download/'):
            # Download a received file
            filename = parsed_path.path[len('/download/'):]
            fpath = os.path.join(UPLOAD_DIR, filename)
            if os.path.exists(fpath):
                self.send_response(200)
                self.send_header('Content-type', 'application/octet-stream')
                self.send_header('Content-Disposition', f'attachment; filename="{filename}"')
                self.end_headers()
                with open(fpath, 'rb') as f:
                    self.wfile.write(f.read())
            else:
                self.send_response(404)
                self.end_headers()

        else:
            # Serve static files (css, js, etc.)
            filepath = parsed_path.path.lstrip('/')
            if os.path.exists(filepath):
                self.send_response(200)
                if filepath.endswith('.css'):
                    self.send_header('Content-type', 'text/css')
                elif filepath.endswith('.js'):
                    self.send_header('Content-type', 'application/javascript')
                else:
                    self.send_header('Content-type', 'application/octet-stream')
                self.end_headers()
                with open(filepath, 'rb') as f:
                    self.wfile.write(f.read())
            else:
                self.send_response(404)
                self.end_headers()

    def do_POST(self):
        parsed_path = urlparse(self.path)

        if parsed_path.path == '/upload':
            # Receive uploaded file
            content_length = int(self.headers.get('Content-Length', 0))
            content_type = self.headers.get('Content-Type', '')

            # Parse multipart form data
            boundary = content_type.split('boundary=')[-1] if 'boundary=' in content_type else None

            if not boundary:
                self.send_response(400)
                self.end_headers()
                self.wfile.write(b'Missing boundary')
                return

            body = self.rfile.read(content_length)

            # Simple multipart parser
            parts = body.split(b'--' + boundary.encode())
            filename = None
            file_data = None

            for part in parts:
                if b'Content-Disposition' in part:
                    header_part, _, data_part = part.partition(b'\r\n\r\n')
                    data_part = data_part.rstrip(b'\r\n--')

                    if b'filename=' in header_part:
                        # File upload
                        import re
                        match = re.search(rb'filename="([^"]+)"', header_part)
                        if match:
                            filename = match.group(1).decode()
                            file_data = data_part

                    elif b'name="filename"' in header_part:
                        filename = data_part.decode().strip()

            if filename and file_data:
                filepath = os.path.join(UPLOAD_DIR, filename)
                with open(filepath, 'wb') as f:
                    f.write(file_data)

                self.send_response(200)
                self.send_header('Content-type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(json.dumps({'status': 'success', 'filename': filename}).encode())
            else:
                self.send_response(400)
                self.send_header('Content-type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(json.dumps({'status': 'error', 'message': 'No file received'}).encode())
        else:
            self.send_response(404)
            self.end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def log_message(self, format, *args):
        print(f"[{self.log_date_time_string()}] {format % args}")

if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))

    with socketserver.TCPServer(("", PORT), FileShareHandler) as httpd:
        print(f"=" * 50)
        print(f"  FileShare Server running on port {PORT}")
        print(f"=" * 50)
        print(f"  Share your local IP with devices on same WiFi")
        print(f"  Press Ctrl+C to stop")
        print(f"=" * 50)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer stopped")