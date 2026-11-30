#!/usr/bin/env python3
"""Static server that tells the browser never to cache. Use while developing."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import sys

class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
print(f"serving {__import__('os').getcwd()} on http://localhost:{port}  (no caching)")
ThreadingHTTPServer(("", port), NoCache).serve_forever()
