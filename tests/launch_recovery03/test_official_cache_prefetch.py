import hashlib, importlib.util, io, json, tempfile, unittest
from pathlib import Path
from unittest.mock import patch

from scripts.launch_recovery03 import official_cache_prefetch as m

class Response(io.BytesIO):
    def __init__(self,body,status=200,headers=None):
        super().__init__(body);self.code=status;self.headers=headers or {}

class Tests(unittest.TestCase):
    def test_unpadded_cache_sha1_still_exact(self):
        raw=next(str(i).encode() for i in range(1000) if hashlib.sha1(str(i).encode()).hexdigest().startswith('0'))
        h=hashlib.sha1(raw).hexdigest()
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);p=root/'g/a/1'/h.lstrip('0')/'a.jar';p.parent.mkdir(parents=True);p.write_bytes(raw)
            rows,total=m.v._cache_inventory(root)
            self.assertEqual(rows[0][3],h);self.assertEqual(rows[0][1],p)
            self.assertEqual(total,len(raw))

    def test_exact_react_only(self):
        u='https://repo.maven.apache.org'+m.REACT
        h=[{'from':u,'to':'https://repo.reactnative.dev'+m.REACT,'status':301}]
        m.validate_redirect(u,h[0]['to'],h)
        with self.assertRaises(Exception):m.validate_redirect(u,'https://evil.test'+m.REACT,[{**h[0],'to':'https://evil.test'+m.REACT}])
        with self.assertRaises(Exception):m.validate_redirect(u,h[0]['to']+'.other',h)

    def test_official_bytes_and_sidecars_then_replay(self):
        raw=b'public jar bytes';h=hashlib.sha256(raw).hexdigest();h1=hashlib.sha1(raw).hexdigest()
        u=m.v.REPOSITORIES[0]+'/g/a/1/a.jar';bodies={u:raw,u+'.sha256':h.encode(),u+'.sha1':h1.encode()}
        class Opener:
            def open(self,req,timeout):return Response(bodies[req.full_url])
        with tempfile.TemporaryDirectory() as td:
            d=Path(td);(d/'a.jar').write_bytes(raw);t=m.PublicTransport(d)
            with patch.object(m.request,'build_opener',return_value=Opener()):t.official({'key':('g','a','1','a.jar'),'bytes':len(raw),'sha256':h,'relativePath':'a.jar'})
            with patch.object(m,'CACHE',d):self.assertEqual(t.replay(u,100)['body'],raw)
            self.assertEqual((t.completed,t.requests,t.body_bytes),(1,3,len(raw)+104))
            (d/'a.jar').write_bytes(b'changed')
            with patch.object(m,'CACHE',d),self.assertRaises(Exception):t.replay(u,100)

    def test_mismatch_and_no_retry(self):
        class Opener:
            def open(self,req,timeout):return Response(b'wrong')
        with tempfile.TemporaryDirectory() as td:
            t=m.PublicTransport(Path(td));u=m.v.REPOSITORIES[0]+'/g/a/1/a.jar'
            with patch.object(m.request,'build_opener',return_value=Opener()):
                with self.assertRaisesRegex(RuntimeError,'CACHE_BYTES_MISMATCH'):t.fetch(u,100,{'relativePath':'a.jar','bytes':5,'sha256':'0'*64})
                with self.assertRaisesRegex(RuntimeError,'RETRY'):t.fetch(u,100)

    def test_body_budget_stops(self):
        class Opener:
            def open(self,req,timeout):return Response(b'12345')
        with tempfile.TemporaryDirectory() as td:
            t=m.PublicTransport(Path(td))
            with patch.object(m,'MAX_BYTES',4),patch.object(m.request,'build_opener',return_value=Opener()),self.assertRaisesRegex(RuntimeError,'BODY_BUDGET'):
                t.fetch(m.v.REPOSITORIES[0]+'/g/a/1/a.jar',100)

    def test_404_large_html_is_closed_without_body_read(self):
        class NoRead(Response):
            def read(self,*args):raise AssertionError('404 body must not be read')
        class Opener:
            def open(self,req,timeout):return NoRead(b'x'*9999,404,{'Content-Length':'9999'})
        with tempfile.TemporaryDirectory() as td:
            t=m.PublicTransport(Path(td))
            with patch.object(m.request,'build_opener',return_value=Opener()):row=t.fetch(m.v.REPOSITORIES[0]+'/g/a/1/a.jar.sha256',1024)
            self.assertEqual(row['status'],404);self.assertEqual(t.body_bytes,0)
            self.assertEqual(row['bodyReadPolicy'],'HTTP404_HEADER_ONLY_CLOSED')

if __name__=='__main__':unittest.main()
