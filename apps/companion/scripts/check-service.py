"""Exercise the companion routes with Wrangler's local-only runtime and a fresh store."""
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
import json, os, signal, socket, subprocess, time

root=Path(__file__).resolve().parents[1]
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0))
    port=sock.getsockname()[1]
url=f'http://127.0.0.1:{port}/api/v1/companion/'
with TemporaryDirectory() as state:
    process=subprocess.Popen([str(root.parent/'workers/api/node_modules/.bin/wrangler'),'dev',
        '--config','configuration/wrangler.jsonc','--local','--port',str(port),'--persist-to',state],
        start_new_session=True,cwd=root,env={**os.environ,'CI':'1','WRANGLER_SEND_METRICS':'false'})
    try:
        for i in range(90):
            if process.poll() is not None:
                raise RuntimeError('Worker stopped before serving requests')
            try:
                data=json.load(urlopen(url+'features',timeout=4))
                assert data==dict(stage=True,voice=True)
                break
            except HTTPError:
                raise
            except (URLError, TimeoutError):
                time.sleep(1)
        else:
            raise RuntimeError('Worker did not start')
        for method,path in [('GET','manage'),('PUT','manage/features'),('POST','manage/review')]:
            try:
                urlopen(Request(url+path,method=method),timeout=5)
                raise AssertionError('Expected a sign-in requirement')
            except HTTPError as exc:
                assert exc.code==401,(method,path,exc.code)
        print('Local flags and three sign-in requirements passed')
    finally:
        if process.poll() is None:
            os.killpg(process.pid,signal.SIGTERM)
            process.wait(timeout=12)
