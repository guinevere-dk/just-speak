"""Bounded public metadata acquisition only, never tools or executable inputs."""
import hashlib
import json
from pathlib import Path
import re
import time
import urllib.request
import urllib.error
from .prepare import check_directory
from .validator import require,Rejected


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        raise Rejected('PUBLIC_REDIRECT_REJECTED')


def acquire(root, records, deadline):
    """At most three public Maven examples, each with official SHA256 sidecar.

    No retries, redirects, proxies, credentials, lifecycle or subprocesses.
    Existing HG04 hashes are corroborating observations, not initial trust.
    """
    root=Path(root);check_directory(root)
    require(0<len(records)<=3)
    output=root/'metadata-examples';output.mkdir(exist_ok=False)
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
    receipt={'requests':0,'responseBodyBytes':0,'files':[],'status':'PARTIAL','paidServicesUsed':False}
    def get(url, destination, maximum):
        require(time.time()<deadline and receipt['requests']<6)
        require(re.fullmatch(r'https://repo\.maven\.apache\.org/maven2/com/google/guava/[A-Za-z0-9_./+-]+',url) is not None)
        receipt['requests']+=1
        with opener.open(urllib.request.Request(url,headers={'Accept':'application/octet-stream'}),timeout=30) as response:
            require(response.status==200 and response.geturl()==url)
            declared=response.headers.get('Content-Length')
            require(declared is None or int(declared)<=maximum)
            with destination.open('xb') as stream:
                total=0
                while True:
                    require(time.time()<deadline)
                    b=response.read(min(16384,maximum-total+1))
                    if not b:break
                    total+=len(b);receipt['responseBodyBytes']+=len(b)
                    require(total<=maximum and receipt['responseBodyBytes']<=1024*1024)
                    stream.write(b)
        return destination.read_bytes()
    try:
        for r in records:
            require(set(r)=={'name','url','observedSha256'} and
                    re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,128}\.(?:pom|module)',r['name']) is not None and
                    re.fullmatch(r'[a-f0-9]{64}',r['observedSha256']) is not None and
                    r['url'].split('/')[-1]==r['name'] and '..' not in r['url'].split('/'))
            raw=get(r['url'],output/r['name'],128*1024)
            checksum=get(r['url']+'.sha256',output/(r['name']+'.sha256'),4096).decode('ascii').strip()
            require(re.fullmatch(r'[a-fA-F0-9]{64}',checksum) is not None)
            actual=hashlib.sha256(raw).hexdigest();require(actual==checksum.lower() and actual==r['observedSha256'])
            receipt['files'].append({'path':r['name'],'size':len(raw),'sha256':actual,'origin':r['url'],
                                     'integrity':'OFFICIAL_HTTPS_SHA256_SIDECAR_MATCH',
                                     'independentSignatureVerified':False})
        receipt['status']='PUBLIC_METADATA_BYTES_VERIFIED'
    except Exception as error:
        receipt['status']='PUBLIC_METADATA_ACQUISITION_STOP'
        receipt['errorCode']=('HTTP_'+str(error.code) if isinstance(error,urllib.error.HTTPError) and
                              type(error.code) is int and 100<=error.code<=599 else 'PUBLIC_METADATA_CHECK_OR_TRANSPORT_FAILED')
    with (root/'metadata-acquisition.json').open('x',encoding='ascii') as f:json.dump(receipt,f,indent=2)
    return receipt
