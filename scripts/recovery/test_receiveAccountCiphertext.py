"""Offline guards only: all receive output/filesystem operations are mocked."""
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import stat
import struct
import types
import unittest
from unittest import mock

spec=importlib.util.spec_from_file_location('receiver',Path(__file__).with_name('receiveAccountCiphertext.py'))
receiver=importlib.util.module_from_spec(spec);spec.loader.exec_module(receiver)


class Guards(unittest.TestCase):
    filename='account-backup.zip'
    def setUp(self):
        self.body=b'synthetic-ciphertext'
        self.expected={'file':str(Path(r'C:\Synthetic')/self.filename),'bytes':len(self.body),'sha256':hashlib.sha256(self.body).hexdigest()}
        self.module=types.SimpleNamespace()
        module=self.module
        class FakeReceiver:
            def _handle_file(self,offer):
                self.abs_destname=self._decide_destname('file',offer['file']['filename'])
                self.xfersize=offer['file']['filesize']
                return module.open(self.abs_destname+'.tmp','wb')
        self.module.Receiver=FakeReceiver
        receiver.install_guards(self.module,self.expected)

    def test_frame_leaves_pairing_code_for_cli_stdin_prompt(self):
        raw=json.dumps(self.expected).encode();stream=io.BytesIO(struct.pack('!I',len(raw))+raw+b'71-synthetic-code\n')
        self.assertEqual(receiver.read_frame(stream),self.expected)
        self.assertEqual(stream.readline(),b'71-synthetic-code\n')

    def test_frame_rejects_size_type_digest_filename_and_truncation(self):
        for field,value in [('bytes',True),('bytes',receiver.MAX_BYTES+1),('sha256','x'*64),('file',r'C:\Synthetic\other.zip')]:
            changed={**self.expected,field:value};raw=json.dumps(changed).encode()
            with self.assertRaises(RuntimeError):receiver.read_frame(io.BytesIO(struct.pack('!I',len(raw))+raw))
        for value in (b'',struct.pack('!I',2049),struct.pack('!I',50)+b'{}'):
            with self.assertRaises(RuntimeError):receiver.read_frame(io.BytesIO(value))

    def test_directory_text_and_remove_existing_are_always_rejected(self):
        instance=self.module.Receiver()
        for name in ('_handle_directory','_handle_text','_remove_existing'):
            with self.assertRaises(RuntimeError):getattr(instance,name)({'SYNTHETIC_SECRET':True})

    def test_offer_mismatch_rejected_before_open(self):
        for value in ({'filename':'other.zip','filesize':len(self.body)}, {'filename':'account-backup.zip','filesize':True}, {'filename':'account-backup.zip','filesize':len(self.body)+1}, {'filename':'account-backup.zip','filesize':len(self.body),'extra':True}):
            with mock.patch.object(receiver.builtins,'open') as opened:
                with self.assertRaises(RuntimeError):self.module.Receiver()._handle_file({'file':value})
                opened.assert_not_called()

    def test_existing_final_or_partial_never_opened_or_removed(self):
        for existing in (self.expected['file'],self.expected['file']+'.tmp'):
            with mock.patch.object(receiver.os.path,'lexists',side_effect=lambda p:p==existing),mock.patch.object(receiver.builtins,'open') as opened:
                with self.assertRaises(RuntimeError):self.module.Receiver()._decide_destname('file','account-backup.zip')
                opened.assert_not_called()

    def test_exclusive_temp_and_prewrite_bound(self):
        raw=io.BytesIO()
        with mock.patch.object(receiver.os.path,'lexists',return_value=False),mock.patch.object(receiver.builtins,'open',return_value=raw) as opened:
            output=self.module.Receiver()._handle_file({'file':{'filename':'account-backup.zip','filesize':len(self.body)}})
            opened.assert_called_once_with(self.expected['file']+'.tmp','x+b')
            output.write(self.body)
            with self.assertRaises(RuntimeError):output.write(b'x')
            self.assertEqual(raw.getvalue(),self.body)

    def finish(self,body,existing=False,links=1):
        class File(io.BytesIO):
            name=self.expected['file']+'.tmp'
            def fileno(self):return 7
        raw=File();output=receiver.BoundedFile(raw,len(self.body));output.write(body)
        instance=self.module.Receiver();instance.abs_destname=self.expected['file']
        observed=types.SimpleNamespace(st_mode=stat.S_IFREG|0o600,st_nlink=links,st_size=len(body))
        with mock.patch.object(receiver.os,'fsync'),mock.patch.object(receiver.os,'fstat',return_value=observed),mock.patch.object(receiver.os.path,'lexists',return_value=existing),mock.patch.object(receiver.os,'rename') as renamed:
            self.rename=renamed
            instance._write_file(output)

    def test_hash_verified_before_final_publication(self):
        self.finish(self.body)
        self.rename.assert_called_once_with(self.expected['file']+'.tmp',self.expected['file'])

    def test_bad_hash_hardlink_or_existing_final_is_never_published(self):
        for body,existing,links in ((b'X'*len(self.body),False,1),(self.body,True,1),(self.body,False,2)):
            with self.assertRaises(RuntimeError):self.finish(body,existing,links)
            self.rename.assert_not_called()


class GatewayGuards(Guards):
    filename='gateway-backup.zip'

    def test_exclusive_temp_and_prewrite_bound(self):
        raw=io.BytesIO()
        with mock.patch.object(receiver.os.path,'lexists',return_value=False),mock.patch.object(receiver.builtins,'open',return_value=raw) as opened:
            output=self.module.Receiver()._handle_file({'file':{'filename':'gateway-backup.zip','filesize':len(self.body)}})
            opened.assert_called_once_with(self.expected['file']+'.tmp','x+b')
            output.write(self.body)
            with self.assertRaises(RuntimeError):output.write(b'x')

    def test_account_offer_refused_for_gateway_request(self):
        with mock.patch.object(receiver.builtins,'open') as opened:
            with self.assertRaises(RuntimeError):self.module.Receiver()._handle_file({'file':{'filename':'account-backup.zip','filesize':len(self.body)}})
            opened.assert_not_called()

if __name__=='__main__':unittest.main()
