"""Synthetic cache boundary confirmation, no production cache input."""
import tempfile
from pathlib import Path
import unittest
from scripts.hosted_graph02.cache_observations import CACHE_PATH, collect_cache_inventory

class CacheBoundary(unittest.TestCase):
    def run_fixture(self, names):
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as folder:
            work=Path(folder)
            for name in names:
                p=work/CACHE_PATH/'org.example/plugin/1.0'/name/'plugin.jar'
                p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b'synthetic public bytes')
            return collect_cache_inventory(work)
    def test_lowercase_40_and_64_accepted(self):
        r=self.run_fixture(['a'*40,'b'*64]);self.assertEqual(r['status'],'COMPLETE');self.assertEqual(len(r['artifacts']),2)
    def test_hash_directory_rejection_conditions(self):
        for name in ['C'*40,'a'*39,'a'*41,'g'*40,'a'*63,'a'*65,'not-a-digest']:
            with self.subTest(name=name):
                r=self.run_fixture(['a'*40,name]);self.assertEqual(r['status'],'PARTIAL')
                self.assertEqual(r['errors'],[{'errorCode':'CACHE_HASH_DIRECTORY','stage':'PATH_VALIDATION','count':1}])
                self.assertEqual(len(r['artifacts']),1)
    def test_64_rejections_are_entries_not_proven_artifact_count(self):
        r=self.run_fixture(['a'*40]+['invalid'+str(i) for i in range(64)])
        self.assertEqual(r['rejectedEntryCount'],64);self.assertEqual(len(r['artifacts']),1)
        self.assertFalse(r['cacheInventoryComplete']);self.assertEqual(r['errors'][0]['count'],64)
