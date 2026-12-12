from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import Request, urlopen
import json
import os

ROOT = Path(__file__).resolve().parent
RPC_METHODS = {
    "eth_accounts", "eth_blockNumber", "eth_call", "eth_chainId", "eth_estimateGas",
    "eth_feeHistory", "eth_gasPrice", "eth_getBalance", "eth_getBlockByHash",
    "eth_getBlockByNumber", "eth_getCode", "eth_getLogs", "eth_getStorageAt",
    "eth_getTransactionByHash", "eth_getTransactionCount", "eth_getTransactionReceipt",
    "eth_maxPriorityFeePerGas", "eth_sendRawTransaction", "eth_sendTransaction",
    "net_version", "web3_clientVersion",
}


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        if self.path != "/rpc":
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 1048576:
                self.send_error(413)
                return
            payload = json.loads(self.rfile.read(length))
            calls = payload if isinstance(payload, list) else [payload]
            if not 0 < len(calls) <= 100 or any(
                not isinstance(call, dict) or call.get("jsonrpc") != "2.0"
                or not isinstance(call.get("method"), str)
                or call["method"] not in RPC_METHODS for call in calls
            ):
                self.send_error(403, "RPC method is not available in this demo")
                return
            request = Request(
                os.environ.get("DAO_RPC_URL", "http://127.0.0.1:8545"),
                data=json.dumps(payload).encode(),
                headers={"Content-Type": "application/json"},
            )
            with urlopen(request, timeout=15) as response:
                data = response.read()
        except (ValueError, UnicodeError):
            self.send_error(400, "Invalid JSON-RPC request")
            return
        except OSError:
            self.send_error(502, "Demo network is unavailable")
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/ethers.js":
            script = ROOT / "node_modules/ethers/dist/ethers.min.js"
            if not script.exists():
                self.send_error(404, "Run npm start first")
                return
            data = script.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        else:
            super().do_GET()


if __name__ == "__main__":
    handler = partial(Handler, directory=str(ROOT / "web"))
    port = int(os.environ.get("DAO_WEB_PORT", "3000"))
    print(f"Open http://127.0.0.1:{port}", flush=True)
    try:
        ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()
    except KeyboardInterrupt:
        pass
