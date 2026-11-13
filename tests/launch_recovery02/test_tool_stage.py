import hashlib,pathlib,tempfile,unittest,zipfile,stat
from scripts.launch_recovery02.tool_stage import stage_tool_zip,ToolStageError
class ToolStageTests(unittest.TestCase):
 def fixture(self,entries):
  t=tempfile.TemporaryDirectory();self.addCleanup(t.cleanup);r=pathlib.Path(t.name);p=r/'a.zip'
  with zipfile.ZipFile(p,'w') as z:
   for name,content in entries:
    item=zipfile.ZipInfo('placeholder');item.filename=name;item.orig_filename=name;z.writestr(item,content)
  return r,p,hashlib.sha256(p.read_bytes()).hexdigest()
 def run_stage(self,r,p,h,**kw):return stage_tool_zip(p,r/'fresh',approved_parent=r,expected_sha256=h,**kw)
 def test_exact_new_files(self):
  r,p,h=self.fixture([('dist/a.dll',b'a'),('dist/bin/b.exe',b'b')]);v=self.run_stage(r,p,h,strip_prefix='dist');self.assertEqual(v['fileCount'],2);self.assertEqual((r/'fresh/bin/b.exe').read_bytes(),b'b')
 def test_wrong_digest_no_write(self):
  r,p,h=self.fixture([('a',b'x')]);self.assertRaisesRegex(ToolStageError,'HASH',self.run_stage,r,p,'0'*64);self.assertFalse((r/'fresh').exists())
 def test_existing_preserved(self):
  r,p,h=self.fixture([('a',b'x')]);(r/'fresh').mkdir();(r/'fresh/keep').write_text('old');self.assertRaisesRegex(ToolStageError,'EXISTS',self.run_stage,r,p,h);self.assertEqual((r/'fresh/keep').read_text(),'old')
 def test_unsafe_and_collision(self):
  for names in [('.','b'),('a/','a'),('a','A'),('a','a/b'),('A/b','a/c'),('bad'+chr(1),'c'),('../x','b'),('/x','b'),('a:stream','b'),('a/./b','c'),('NUL.txt','b'),('a\\b','c')]:
   with self.subTest(names=names):
    r,p,h=self.fixture([(n,b'x') for n in names]);self.assertRaises(ToolStageError,self.run_stage,r,p,h);self.assertFalse((r/'fresh').exists())
 def test_symlink(self):
  r,p,h=self.fixture([])
  with zipfile.ZipFile(p,'w') as z:
   i=zipfile.ZipInfo('link');i.external_attr=(stat.S_IFLNK|0o777)<<16;z.writestr(i,'other')
  self.assertRaisesRegex(ToolStageError,'TYPE',self.run_stage,r,p,hashlib.sha256(p.read_bytes()).hexdigest());self.assertFalse((r/'fresh').exists())
 def test_wrong_prefix(self):
  r,p,h=self.fixture([('other/a',b'x')]);self.assertRaisesRegex(ToolStageError,'PREFIX',self.run_stage,r,p,h,strip_prefix='dist')
 def test_empty_archive(self):
  r,p,h=self.fixture([]);self.assertRaisesRegex(ToolStageError,'EMPTY',self.run_stage,r,p,h)
 def test_hardlink_rejected(self):
  import os
  r,p,h=self.fixture([('a',b'x')]);os.link(p,r/'alias.zip');self.assertRaisesRegex(ToolStageError,'FILE',self.run_stage,r,p,h)
 def test_final_unexpected_empty_directory_rejected(self):
  from unittest import mock
  r,p,h=self.fixture([('bin/tool.exe',b'public')]);close=zipfile.ZipFile.close;injected=[]
  def after_close(archive):
   close(archive)
   if (r/'fresh/bin/tool.exe').exists() and not injected:
    (r/'fresh/unexpected-empty').mkdir();injected.append(True)
  with mock.patch.object(zipfile.ZipFile,'close',after_close):
   self.assertRaisesRegex(ToolStageError,'OUTPUT_INVENTORY',self.run_stage,r,p,h)
  self.assertTrue(injected);self.assertTrue((r/'fresh/unexpected-empty').is_dir())
  self.assertEqual((r/'fresh/bin/tool.exe').read_bytes(),b'public')
 def test_final_directory_reparse_observation_rejected(self):
  # Model the Windows lstat reparse flag after extraction, without requiring
  # administrator/symlink creation rights or pointing at any real user path.
  from unittest import mock
  from types import SimpleNamespace
  r,p,h=self.fixture([('bin/tool.exe',b'public')]);close=zipfile.ZipFile.close;lstat=pathlib.Path.lstat;active=[]
  def after_close(archive):
   close(archive)
   if (r/'fresh/bin/tool.exe').exists():active.append(True)
  def observed(path,*args,**kwargs):
   state=lstat(path,*args,**kwargs)
   if active and path==r/'fresh/bin':
    fields={key:getattr(state,key) for key in dir(state) if key.startswith('st_')}
    fields['st_file_attributes']=getattr(state,'st_file_attributes',0)|0x400
    return SimpleNamespace(**fields)
   return state
  with mock.patch.object(zipfile.ZipFile,'close',after_close),mock.patch.object(pathlib.Path,'lstat',observed):
   self.assertRaisesRegex(ToolStageError,'DIRECTORY_BOUNDARY',self.run_stage,r,p,h)
  self.assertTrue(active);self.assertEqual((r/'fresh/bin/tool.exe').read_bytes(),b'public')
if __name__=='__main__':unittest.main()
