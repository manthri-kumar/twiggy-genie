"""Fetch only mongod from the official Windows ZIP using HTTP range requests."""
import io, os, urllib.request, zipfile, pathlib
url = 'https://fastdl.mongodb.org/windows/mongodb-windows-x86_64-7.0.14.zip'
class Remote(io.RawIOBase):
    def __init__(self):
        with urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=30) as r:
            self.size = int(r.headers['Content-Length'])
        self.pos = 0
    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.pos
    def seek(self, offset, whence=0):
        self.pos = offset if whence == 0 else self.pos + offset if whence == 1 else self.size + offset
        return self.pos
    def read(self, size=-1):
        if size < 0: size = self.size - self.pos
        size = min(size, self.size - self.pos)
        if size <= 0: return b''
        req = urllib.request.Request(url, headers={'Range': f'bytes={self.pos}-{self.pos+size-1}'})
        with urllib.request.urlopen(req, timeout=90) as r:
            if r.status != 206: raise RuntimeError('Range requests unavailable')
            data = r.read()
        self.pos += len(data)
        return data
target = pathlib.Path('.cache/mongodb7')
target.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(Remote()) as z:
    member = next(n for n in z.namelist() if n.endswith('/bin/mongod.exe'))
    with z.open(member) as src, (target/'mongod.exe').open('wb') as dst:
        import shutil
        shutil.copyfileobj(src, dst, length=4*1024*1024)
print(target/'mongod.exe')
