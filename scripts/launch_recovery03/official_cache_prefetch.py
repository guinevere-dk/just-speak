"""Task-only public cache authentication; no Gradle, keys, or original writes."""
from __future__ import annotations
import argparse, base64, concurrent.futures, hashlib, json, os, re, sys, threading, time
from pathlib import Path
from urllib import request, error

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
from scripts.launch_recovery03 import verification as v

ROOT = None
CACHE = None
OUT = None
PRIOR = None
RELEASE = None
POLICY = REPO / 'coordination/reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/verification-metadata-a3-candidate.xml'
INITIAL_UNRECORDED_REQUESTS = 0
MAX_BYTES = 2 * 1024**3
MAX_SECONDS = 1200
MAX_REQUESTS = 6000
REACT = '/maven2/com/facebook/react/react-android/0.86.3/react-android-0.86.3-release.aar'
ORIGINAL_REDIRECT_CHECK = v.validate_redirect_chain

def require(ok, code):
    if not ok: raise RuntimeError(code)

def validate_redirect(requested, final, hops):
    # One known official mirror handoff, including its small checksum sidecars.
    suffix = requested.removeprefix('https://repo.maven.apache.org')
    if requested.startswith('https://repo.maven.apache.org') and suffix in (REACT, REACT+'.sha256', REACT+'.sha1') and hops:
        require(hops == [{'from': requested, 'to': 'https://repo.reactnative.dev'+suffix, 'status': 301}]
                and final == 'https://repo.reactnative.dev'+suffix, 'REACT_EXACT_REDIRECT')
        return
    ORIGINAL_REDIRECT_CHECK(requested, final, hops)

class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs): return None

class PublicTransport:
    def __init__(self, output):
        self.output=output; self.started=time.monotonic(); self.lock=threading.Lock()
        self.seen=set(); self.proofs={}; self.requests=0; self.body_bytes=0; self.completed=0
        self.failed=threading.Event()

    def resume(self, prior):
        summary=json.loads((prior/'result.json').read_text())
        if summary.get('priorProofDirectory'):
            require(re.fullmatch(r'[A-Za-z0-9_-]+',summary['priorProofDirectory']), 'PRIOR_PROOF_NAME')
            self.resume(prior.parent/summary['priorProofDirectory'])
        self.requests=summary['actualNewHttpRequests'];self.body_bytes=summary['actualNewResponseBodyBytes']
        started_wall=(prior/'result.json').stat().st_mtime-summary['elapsedSeconds']
        self.started=time.monotonic()-(time.time()-started_wall)
        for line in (prior/'http-observations.jsonl').read_text().splitlines():
            row=json.loads(line);url=row.pop('requestedUrl');self.proofs[url]=row
            self.seen.add(url)
            self.seen.update(h['to'] for h in row['redirects'])

    def checkpoint(self):
        require(not self.failed.is_set(), 'OTHER_PUBLIC_REQUEST_FAILED')
        require(time.monotonic()-self.started < MAX_SECONDS, 'PUBLIC_TIME_LIMIT')

    def record(self, url, row):
        with self.lock:
            require(url not in self.proofs, 'DUPLICATE_PROOF')
            self.proofs[url]=row
            with (self.output/'http-observations.jsonl').open('a', encoding='utf-8') as f:
                f.write(json.dumps({'requestedUrl':url, **row}, sort_keys=True)+'\n')

    def fetch(self, url, maximum, artifact=None):
        self.checkpoint()
        require(any(url.startswith(r+'/') for r in v.REPOSITORIES), 'URL_NOT_OFFICIAL')
        require(not any(c in url for c in ('?', '#', '%', '\\')), 'URL_SYNTAX')
        current=url; hops=[]; opener=request.build_opener(request.ProxyHandler({}), NoRedirect())
        while True:
            self.checkpoint()
            with self.lock:
                require(current not in self.seen and self.requests<MAX_REQUESTS, 'URL_RETRY_OR_REQUEST_LIMIT:'+current)
                self.seen.add(current); self.requests+=1
                with (self.output/'request-starts.jsonl').open('a',encoding='utf-8') as f:
                    f.write(json.dumps({'url':current,'requestedUrl':url,'number':self.requests})+'\n')
            req=request.Request(current, headers={'User-Agent':'MyOPIc-public-cache-verifier/1', 'Accept-Encoding':'identity'})
            try: response=opener.open(req, timeout=30)
            except error.HTTPError as e: response=e
            with response:
                status=response.code
                with self.lock:
                    with (self.output/'response-headers.jsonl').open('a',encoding='utf-8') as f:
                        f.write(json.dumps({'url':current,'status':status,'contentLength':response.headers.get('Content-Length')})+'\n')
                if status in (301,302,303,307,308):
                    target=response.headers.get('Location','')
                    candidate=hops+[{'from':current,'to':target,'status':status}]
                    validate_redirect(url,target,candidate)
                    if target in self.proofs:
                        prior=self.proofs[target]
                        require(prior['status']==404,'REDIRECT_ALREADY_OBSERVED_NON404')
                        row={**prior,'url':target,'redirects':candidate,'source':'REUSED_CURRENT_OFFICIAL_404_AFTER_NEW_REDIRECT'}
                        self.record(url,row);return row
                    hops=candidate;current=target;continue
                require(status in (200,404), 'OFFICIAL_HTTP_'+str(status)+':'+current)
                if status==404:
                    row={'url':current,'status':404,'redirects':hops,'bytes':0,'sha256':hashlib.sha256(b'').hexdigest(),
                        'sha1':hashlib.sha1(b'').hexdigest(),'source':'CURRENT_OFFICIAL_HTTPS','bodyBase64':'',
                        'bodyReadPolicy':'HTTP404_HEADER_ONLY_CLOSED','declaredContentLength':response.headers.get('Content-Length')}
                    self.record(url,row);return row
                limit=min(maximum,65536) if status==404 else maximum
                n=0; h256=hashlib.sha256(); h1=hashlib.sha1(); chunks=[]
                while True:
                    self.checkpoint(); chunk=response.read(min(131072,limit-n+1))
                    if not chunk: break
                    n+=len(chunk)
                    with self.lock:
                        self.body_bytes+=len(chunk)
                        require(self.body_bytes<=MAX_BYTES,'PUBLIC_BODY_BUDGET')
                    require(n<=limit,'PUBLIC_RESPONSE_LIMIT')
                    h256.update(chunk);h1.update(chunk)
                    if status==404 or artifact is None: chunks.append(chunk)
                row={'url':current,'status':status,'redirects':hops,'bytes':n,
                     'sha256':h256.hexdigest(),'sha1':h1.hexdigest(),'source':'CURRENT_OFFICIAL_HTTPS'}
                if status==200 and artifact is not None:
                    require(n==artifact['bytes'] and h256.hexdigest()==artifact['sha256'], 'OFFICIAL_CACHE_BYTES_MISMATCH:'+artifact['relativePath'])
                    row['cacheRelativePath']=artifact['relativePath']
                else: row['bodyBase64']=base64.b64encode(b''.join(chunks)).decode('ascii')
                self.record(url,row);return row

    def official(self, artifact):
        group,module,version,name=artifact['key']
        suffix='/'+group.replace('.','/')+'/'+module+'/'+version+'/'+artifact.get('remoteName',name)
        for repo in v.REPOSITORIES:
            url=repo+suffix
            row=self.proofs.get(url) or self.fetch(url,v.MAX_FILE_BYTES,artifact)
            if row['status']==200:break
        else: raise RuntimeError('OFFICIAL_NOT_FOUND:'+name)
        values={}
        for kind in ('sha256','sha1'):
            side=self.proofs.get(url+'.'+kind) or self.fetch(url+'.'+kind,1024)
            if side['status']==404:continue
            val=v._parse_published_checksum(base64.b64decode(side['bodyBase64']),kind,artifact.get('remoteName',name))
            require(val==row[kind], 'OFFICIAL_CHECKSUM_MISMATCH:'+name)
            values[kind]=val
        require(values,'OFFICIAL_CHECKSUM_ABSENT:'+name)
        with self.lock:
            self.completed+=1
            with (self.output/'artifact-observations.jsonl').open('a',encoding='utf-8') as f:
                f.write(json.dumps({'key':artifact['key'],'bytes':row['bytes'],'sha256':row['sha256'],'officialUrl':url,'publishedChecksums':values,'independentPublisherSignatureVerified':False})+'\n')

    def replay(self,url,maximum):
        require(url in self.proofs,'MISSING_CURRENT_HTTP_PROOF')
        row=self.proofs[url]
        if 'cacheRelativePath' in row:
            p=CACHE/row['cacheRelativePath']; raw=v._stable_bytes(p,row['bytes'])
        else: raw=base64.b64decode(row['bodyBase64'])
        require(len(raw)<=maximum and len(raw)==row['bytes'] and hashlib.sha256(raw).hexdigest()==row['sha256'], 'REPLAY_BYTES_PROOF')
        validate_redirect(url,row['url'],row['redirects'])
        return {'url':row['url'],'status':row['status'],'body':raw,'redirects':row['redirects']}

def main():
    OUT.mkdir(exist_ok=False)
    transport=PublicTransport(OUT); result={'status':'BLOCKED','GradleCalls':0,'privateInputsRead':0,'existingCachesChanged':0}
    try:
        if PRIOR is not None and PRIOR.exists():
            transport.resume(PRIOR)
            result['priorProofDirectory']=PRIOR.name
            result['previousUnrecordedRequestOutcomes']=INITIAL_UNRECORDED_REQUESTS
            result['fixedPublicUnrecordedRequestsMayBeRechecked']=True
        base=POLICY.read_bytes();pins,_=v._base(base)
        manifest=json.loads((ROOT/'control/cache-copy-manifest.json').read_text(encoding='utf-8-sig'))
        known={r['path'].removeprefix('files-2.1/'):r for r in manifest if r['path'].startswith('files-2.1/')}
        release=json.loads(RELEASE.read_text()); require(release['status']=='PUBLIC_RELEASE_ARTIFACTS_VERIFIED','RELEASE_PROOF_STATUS')
        releases={r['name']:r for r in release['files']}
        rows,total=v._cache_inventory(CACHE);pending=[]
        for key,path,size,hashdir in rows:
            rel=path.relative_to(CACHE).as_posix(); prior=known.get(rel)
            if prior: expected=prior['sha256'];require(size==prior['bytes'],'COPIED_SIZE_CHANGED')
            else:
                evidence=releases.get(key[3]);require(evidence is not None and evidence['bytes']==size,'UNEXPECTED_CACHE_ADDITION')
                urlparts=evidence['url'].split('/maven2/',1)[1].split('/')
                officialkey=('.'.join(urlparts[:-3]),urlparts[-3],urlparts[-2],urlparts[-1])
                require(key==officialkey,'RELEASE_OFFICIAL_GAV_IDENTITY')
                expected=evidence['sha256']
                require(hashlib.sha256(v._stable_bytes(path,size)).hexdigest()==expected,'RELEASE_CACHE_COPY_MISMATCH')
                final=evidence['redirects'][-1]['to'] if evidence['redirects'] else evidence['url']
                validate_redirect(evidence['url'],final,evidence['redirects'])
                if evidence['url'] in transport.proofs:
                    proof=transport.proofs[evidence['url']]
                    require(proof['sha256']==expected and proof['bytes']==size,'RELEASE_PRIOR_PROOF_MISMATCH')
                    if proof.get('cacheRelativePath')!=rel:
                        (OUT/'cache-proof-relocation.json').write_text(json.dumps({'old':proof.get('cacheRelativePath'),'new':rel,'sha256':expected,'newHttpRequests':0}),encoding='utf-8')
                        proof['cacheRelativePath']=rel
                if evidence['url'] not in transport.proofs:transport.record(evidence['url'],{'url':final,'status':200,'redirects':evidence['redirects'],
                    'bytes':size,'sha256':expected,'sha1':hashdir,'cacheRelativePath':rel,
                    'source':'CURRENT_TURN_ALREADY_DOWNLOADED_PUBLIC_RELEASE_BODY',
                    'priorReceiptSha256':hashlib.sha256(RELEASE.read_bytes()).hexdigest()})
            if expected in pins.get(key,()):continue
            require(key not in pins,'UNREVIEWED_EXISTING_PIN_MISMATCH')
            pending.append({'key':key,'bytes':size,'sha256':expected,'relativePath':rel})
        result.update({'cacheFiles':len(rows),'cacheBytes':total,'pendingOfficialArtifacts':len(pending),'reusedExistingPinFiles':len(rows)-len(pending)})
        print(json.dumps({'phase':'OFFICIAL_PREFETCH','artifacts':len(pending),'workers':8}),flush=True)
        def phase(batch):
            with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
                futures={pool.submit(transport.official,row):row for row in batch}
                pending_futures=set(futures);last=time.monotonic()
                while pending_futures:
                    done,pending_futures=concurrent.futures.wait(pending_futures,timeout=15,return_when=concurrent.futures.FIRST_EXCEPTION)
                    for future in done:
                        try:future.result()
                        except BaseException as e:
                            transport.failed.set()
                            for f in pending_futures:f.cancel()
                            raise RuntimeError(str(e)+':artifact='+':'.join(futures[future]['key'])) from None
                    if time.monotonic()-last>=15:
                        print(json.dumps({'phase':'OFFICIAL_PREFETCH','completed':transport.completed,'total':len(pending),'requests':transport.requests,'bodyBytes':transport.body_bytes,'elapsed':round(time.monotonic()-transport.started,1)}),flush=True);last=time.monotonic()
        phase([r for r in pending if r['key'][3].endswith('.module')])
        aliases={}
        for key,path,size,_ in rows:
            if not key[3].endswith('.module'):continue
            raw=v._stable_bytes(path,size);expected=known[path.relative_to(CACHE).as_posix()]['sha256']
            require(hashlib.sha256(raw).hexdigest()==expected,'AUTHENTICATED_MODULE_CHANGED')
            if expected not in pins.get(key,()):
                require(any(p.get('cacheRelativePath')==path.relative_to(CACHE).as_posix() and p['status']==200 and p['sha256']==expected for p in transport.proofs.values()),'MODULE_HTTP_PROOF_MISSING')
            v._merge_module_aliases(aliases,v._module_file_aliases(key,raw,{r[0] for r in rows}))
        for row in pending:
            alias=aliases.get(row['key'])
            if alias:
                require(row['sha256']==alias['sha256'] and row['bytes']==alias['bytes'],'MODULE_ALIAS_CACHE_MISMATCH')
                row['remoteName']=alias['remoteName']
        result['authenticatedModuleFilenameAliases']=len(aliases)
        phase([r for r in pending if not r['key'][3].endswith('.module')])
        v.validate_redirect_chain=validate_redirect
        verified=v.verify_observed_cache(CACHE,base,transport.replay)
        candidate=ROOT/'source/android/gradle/verification-metadata.xml'
        require(not candidate.exists(),'CANDIDATE_POLICY_ALREADY_EXISTS')
        candidate.parent.mkdir(exist_ok=True)
        with candidate.open('xb') as f:f.write(verified['xml_bytes'])
        (OUT/'verified-provenance.json').write_text(json.dumps(verified['provenance'],indent=2),encoding='utf-8')
        (OUT/'verification-metadata.xml').write_bytes(verified['xml_bytes'])
        result.update({'status':'PUBLIC_CACHE_OFFICIAL_VERIFIED','verification':verified['summary'],'policyPath':'source/android/gradle/verification-metadata.xml'})
    except BaseException as e:
        transport.failed.set();result.update({'errorType':type(e).__name__,'error':str(e)})
        print(json.dumps({'status':'BLOCKED','error':str(e)}),flush=True)
    finally:
        result.update({'completedOfficialArtifacts':transport.completed,'actualNewHttpRequests':transport.requests,
            'actualNewResponseBodyBytes':transport.body_bytes,'elapsedSeconds':round(time.monotonic()-transport.started,3),
            'networkWireBytesNotMeasuredHere':True,'newBodyLimitBytes':MAX_BYTES,'timeLimitSeconds':MAX_SECONDS,
            'automaticRetries':0,'independentPublisherSignatureVerified':False})
        (OUT/'result.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
        print(json.dumps(result),flush=True)
    return 0 if result['status']=='PUBLIC_CACHE_OFFICIAL_VERIFIED' else 1

def cli(argv=None):
    global ROOT,CACHE,OUT,PRIOR,RELEASE,INITIAL_UNRECORDED_REQUESTS
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--task-root',required=True)
    parser.add_argument('--output',required=True)
    parser.add_argument('--release-receipt',required=True)
    parser.add_argument('--prior-proof')
    parser.add_argument('--initial-unrecorded-requests',type=int,default=0)
    args=parser.parse_args(argv)
    ROOT=Path(args.task_root).resolve(strict=True)
    CACHE=ROOT/'home/.gradle/caches/modules-2/files-2.1'
    OUT=Path(args.output).resolve()
    RELEASE=Path(args.release_receipt).resolve(strict=True)
    PRIOR=Path(args.prior_proof).resolve(strict=True) if args.prior_proof else None
    require(0<=args.initial_unrecorded_requests<=MAX_REQUESTS,'INITIAL_REQUEST_EVIDENCE')
    INITIAL_UNRECORDED_REQUESTS=args.initial_unrecorded_requests
    return main()

if __name__=='__main__':sys.exit(cli())
