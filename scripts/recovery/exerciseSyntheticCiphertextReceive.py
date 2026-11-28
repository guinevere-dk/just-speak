"""Explicit live test: tiny public fixture, existing local CLI, no real keys.

Caller creates three fresh private directories under artifacts first. Pairing
code and raw output stay in bounded memory; all partial files remain preserved.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
import threading
import time


def main():
    role=sys.argv[2] if len(sys.argv)==3 else 'account'
    if role not in ('account','gateway') or len(sys.argv) not in (2,3): raise RuntimeError('ROLE')
    filename=role+'-backup.zip'
    root=Path(sys.argv[1]).absolute()
    artifacts=Path(__file__).absolute().parents[2]/'artifacts'
    if not root.is_relative_to(artifacts) or set(p.name for p in root.iterdir())!={'source','incoming'}:
        raise RuntimeError('SCOPE')
    if any((root/name).is_symlink() or list((root/name).iterdir()) for name in ('source','incoming')):
        raise RuntimeError('SCOPE')
    body=b'public synthetic ciphertext transport fixture v1\n'
    source=root/'source'/filename
    with source.open('xb') as output:output.write(body)
    destination=root/'incoming'/filename
    expected={'file':str(destination),'bytes':len(body),'sha256':hashlib.sha256(body).hexdigest()}
    processes=[];buffers={};threads=[];exceeded=threading.Event();code_ready=threading.Event()
    started=time.monotonic();phase='SENDER';code=None
    environment={k:v for k,v in os.environ.items() if k.upper() in ('SYSTEMROOT','WINDIR','PATH','TEMP','TMP')}
    def drain(name,stream):
        buffers[name]=bytearray()
        try:
            while True:
                block=stream.read(1)
                if not block:break
                if len(buffers[name])+len(block)>65536:exceeded.set();break
                buffers[name].extend(block)
                if name=='sender.stderr' and re.search(rb'Wormhole code is:\s*([0-9]+(?:-[a-z]+){6})',buffers[name]):code_ready.set()
        except Exception:exceeded.set()
    def launch(name,args,cwd):
        child_env=environment
        if name=='receiver':
            windows=os.environ['SystemRoot']
            child_env={'SystemRoot':windows,'WINDIR':windows,'PATH':str(Path(sys.executable).parent)+';'+str(Path(windows)/'System32')}
        process=subprocess.Popen(args,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,cwd=cwd,env=child_env)
        processes.append(process)
        for kind in ('stdout','stderr'):
            thread=threading.Thread(target=drain,args=(name+'.'+kind,getattr(process,kind)),daemon=True);thread.start();threads.append(thread)
        return process
    result=None
    try:
        sender=launch('sender',[sys.executable,'-I','-B','-m','wormhole','send','--code-length','6','--hide-progress','--no-listen','--no-qr',str(source)],root/'source')
        sender.stdin.close()
        while not code_ready.wait(.1):
            if exceeded.is_set() or sender.poll() is not None or time.monotonic()-started>60:raise RuntimeError('SENDER')
        code=re.search(rb'Wormhole code is:\s*([0-9]+(?:-[a-z]+){6})',buffers['sender.stderr']).group(1)
        phase='RECEIVER'
        helper=Path(__file__).with_name('receiveAccountCiphertext.py')
        receive=launch('receiver',[sys.executable,'-I','-B',str(helper)],root/'incoming')
        raw=json.dumps(expected,separators=(',',':')).encode()
        receive.stdin.write(struct.pack('!I',len(raw))+raw+code+b'\n');receive.stdin.close();code=None
        while any(p.poll() is None for p in processes):
            if exceeded.is_set() or time.monotonic()-started>120:raise RuntimeError('TIMEOUT_OR_OUTPUT')
            time.sleep(.1)
        for thread in threads:thread.join(timeout=2)
        if exceeded.is_set() or any(t.is_alive() for t in threads) or any(p.returncode!=0 for p in processes):raise RuntimeError('EXIT')
        phase='VERIFY'
        actual=destination.read_bytes()
        if actual!=body or source.read_bytes()!=body or destination.stat().st_nlink!=1 or set(p.name for p in destination.parent.iterdir())!={filename}:raise RuntimeError('VERIFY')
        result={'status':'LIVE_SYNTHETIC_CIPHERTEXT_PASS','role':role,'bytes':len(body),'sha256':expected['sha256'],'senderExit':sender.returncode,'receiverExit':receive.returncode,
                'elapsedSeconds':round(time.monotonic()-started,3),'realKeysRead':False,'productionServiceAccess':False,'rawOutputExposed':False,'filesDeleted':0}
    except Exception:
        raw=b'\n'.join(buffers.values())
        diagnostic=next((code for text,code in ((b'UnicodeEncodeError','UNICODE_ENCODING'),(b'No such option','CLI_OPTION'),(b'PermissionError','PERMISSION'),(b'ConnectionRefusedError','CONNECTION_REFUSED'),(b'ModuleNotFoundError','MODULE_NOT_FOUND')) if text in raw),'UNCLASSIFIED')
        result={'status':'STOP','code':'LIVE_SYNTHETIC_CIPHERTEXT_FAILED','phase':phase,'diagnostic':diagnostic,'exits':[p.poll() for p in processes],'partialPreserved':True,'realKeysRead':False,'productionServiceAccess':False,'rawOutputExposed':False}
    finally:
        code=None
        for process in processes:
            if process.poll() is None:process.kill()
            process.wait(timeout=5)
        for buffer in buffers.values():buffer[:]=b'\0'*len(buffer)
    with (root/'public-result.json').open('x',encoding='utf-8') as out:json.dump(result,out,separators=(',',':'))
    print(json.dumps(result,separators=(',',':')))
    return 0 if result['status']=='LIVE_SYNTHETIC_CIPHERTEXT_PASS' else 1


if __name__=='__main__':raise SystemExit(main())
