"""Offline clocks, fake children and synthetic independent evidence only."""
import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

from scripts.hosted_graph02 import execute as driver
from scripts.hosted_graph02.timings import StageTimings, STAGES
import test_execute as legacy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
XML = ('<verification-metadata><components><component group="org.example" name="plugin" version="1">'
       '<artifact name="plugin.jar"><sha256 value="' + 'a' * 64 + '"/></artifact>'
       '</component></components></verification-metadata>')


class TimingContracts(unittest.TestCase):
    def timer(self, values):
        return StageTimings(origin=100, clock=Mock(side_effect=values))

    def test_unentered_stages_are_null_not_zero(self):
        timer = self.timer([])
        self.assertEqual(set(timer.records), set(STAGES))
        for row in timer.records.values():
            self.assertEqual(row, dict(status="NOT_ENTERED", startedMs=None, endedMs=None, elapsedMs=None))

    def test_monotonic_offsets_and_elapsed_use_same_endpoints(self):
        timer = self.timer([101, 104])
        self.assertEqual(timer.run(STAGES[0], lambda: 42), 42)
        self.assertEqual(timer.records[STAGES[0]], dict(status="COMPLETED", startedMs=1000, endedMs=4000, elapsedMs=3000))

    def test_actual_zero_duration_is_distinct_from_unentered(self):
        timer = self.timer([100, 100])
        timer.run(STAGES[0], lambda: None)
        self.assertEqual(timer.records[STAGES[0]]["elapsedMs"], 0)
        self.assertIsNone(timer.records[STAGES[1]]["elapsedMs"])

    def test_early_failure_records_end_without_exception_content(self):
        timer = self.timer([100, 101])
        with self.assertRaises(OSError):
            timer.run(STAGES[0], lambda: (_ for _ in ()).throw(OSError("PRIVATE")))
        self.assertEqual(timer.records[STAGES[0]]["status"], "FAILED")
        self.assertNotIn("PRIVATE", json.dumps(timer.as_dict()))

    def test_deadline_exception_and_process_timeout_are_distinct_from_failure(self):
        timer = self.timer([100, 101, 101, 102])
        with self.assertRaises(driver.ExecutionError):
            timer.run(STAGES[0], lambda: (_ for _ in ()).throw(driver.ExecutionError("EXECUTION_DEADLINE")))
        timer.run(STAGES[2], lambda: {"code": "EXECUTION_DEADLINE", "exitCode": 1}, process=True)
        self.assertEqual(timer.records[STAGES[0]]["status"], "TIMED_OUT")
        self.assertEqual(timer.records[STAGES[2]]["status"], "TIMED_OUT")

    def test_process_failure_and_output_interruption(self):
        timer = self.timer([100, 101, 101, 102])
        timer.run(STAGES[1], lambda: {"code": "PROCESS_FINISHED", "exitCode": 1}, process=True)
        timer.run(STAGES[2], lambda: {"code": "PROCESS_OUTPUT_LIMIT", "exitCode": 1}, process=True)
        self.assertEqual(timer.records[STAGES[1]]["status"], "FAILED")
        self.assertEqual(timer.records[STAGES[2]]["status"], "INTERRUPTED")

    def test_keyboard_interrupt_is_finalized_and_rethrown(self):
        timer = self.timer([100, 101])
        with self.assertRaises(KeyboardInterrupt):
            timer.run(STAGES[0], lambda: (_ for _ in ()).throw(KeyboardInterrupt()))
        self.assertEqual(timer.records[STAGES[0]]["status"], "INTERRUPTED")

    def test_backward_clock_is_unknown_not_negative_duration(self):
        timer = self.timer([102, 101])
        timer.run(STAGES[0], lambda: None)
        self.assertEqual(timer.records[STAGES[0]]["status"], "CLOCK_INVALID")
        self.assertIsNone(timer.records[STAGES[0]]["elapsedMs"])

    def test_unknown_or_duplicate_stage_is_rejected(self):
        timer = self.timer([100, 101])
        with self.assertRaises(ValueError): timer.run("PRIVATE", lambda: None)
        timer.run(STAGES[0], lambda: None)
        with self.assertRaises(ValueError): timer.run(STAGES[0], lambda: None)

    def test_operation_timeout_is_not_mislabelled_as_deadline(self):
        timer = self.timer([100, 101])
        with self.assertRaises(TimeoutError):
            timer.run(STAGES[0], lambda: (_ for _ in ()).throw(TimeoutError('PRIVATE')))
        self.assertEqual(timer.records[STAGES[0]]['status'], 'TIMED_OUT')
        self.assertNotIn('PRIVATE', json.dumps(timer.as_dict()))


class CollectionIndependence(unittest.TestCase):
    def fixture(self, root):
        work, public = root / 'work', root / 'public'
        for name in ('output', 'logs', 'source/android/gradle'):
            (work / name).mkdir(parents=True)
        public.mkdir()
        (work/'source/android/gradle/verification-metadata.xml').write_text(XML)
        (work/'logs/gradle.log').write_text("Error: Cannot find module 'expo-modules-autolinking'\nPRIVATE")
        artifact = work / 'gradle-home/caches/modules-2/files-2.1/org.example/plugin/1' / ('a'*40) / 'plugin.jar'
        artifact.parent.mkdir(parents=True)
        artifact.write_bytes(b'synthetic')
        receipt = {'status': 'GRADLE_FAILED', 'phase': 'GRADLE_FIRST_OBSERVATION',
                   'processes': {'gradle': {'code': 'PROCESS_FINISHED', 'exitCode': 1}}}
        return work, public, receipt

    def check_safe(self, public, receipt):
        text = json.dumps(receipt) + ''.join(p.read_text() for p in public.glob('*.json'))
        self.assertNotIn('PRIVATE', text)
        self.assertNotIn(str(public), text)

    def test_invalid_task_entry_does_not_suppress_metadata_cache_or_errors(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            work, public, receipt = self.fixture(Path(tmp))
            (work/'output/probe-task-entry.json').write_text('{"PRIVATE":true}')
            driver.collect(work, public, receipt)
            self.assertIsNone(receipt['taskExecutionCount'])
            self.assertEqual(receipt['collectionObservations']['phases']['TASK_ENTRY_COLLECTION']['errorCode'], 'TASK_ENTRY_INVALID')
            self.assertTrue((public/'verification-observations.json').exists())
            self.assertTrue(receipt['cacheObservation']['cacheInventoryComplete'])
            self.assertEqual(receipt['errorObservations']['moduleIds'], ['expo-modules-autolinking'])
            self.check_safe(public, receipt)

    def test_invalid_graph_keeps_other_observations(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            work, public, receipt = self.fixture(Path(tmp))
            (work/'output/runtime-graph.json').write_text('PRIVATE')
            driver.collect(work, public, receipt)
            self.assertEqual(receipt['graphStatus'], 'GRAPH_UNSUPPORTED_OR_UNRESOLVED')
            self.assertTrue((public/'verification-observations.json').exists())
            self.assertTrue((public/'observed-artifacts.json').exists())
            self.assertIn('collectionCode', receipt)
            self.check_safe(public, receipt)

    def test_metadata_parse_failure_keeps_cache_and_error_observation(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            work, public, receipt = self.fixture(Path(tmp))
            (work/'source/android/gradle/verification-metadata.xml').write_text('<PRIVATE')
            driver.collect(work, public, receipt)
            self.assertEqual(receipt['collectionObservations']['phases']['METADATA_COLLECTION']['errorCode'], 'METADATA_XML_INVALID')
            self.assertTrue(receipt['cacheObservation']['cacheInventoryComplete'])
            self.assertIn('NODE_MODULE_NOT_FOUND', receipt['errorObservations']['errorKinds'])
            self.check_safe(public, receipt)

    def test_graph_read_failure_does_not_suppress_later_phases(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            work, public, receipt = self.fixture(Path(tmp))
            (work/'output/runtime-graph.json').mkdir()
            driver.collect(work, public, receipt)
            self.assertEqual(receipt['collectionObservations']['phases']['GRAPH_COLLECTION']['errorCode'], 'NONREGULAR_INPUT')
            self.assertTrue((public/'verification-observations.json').exists())
            self.assertTrue((public/'observed-artifacts.json').exists())

    def test_metadata_hash_failure_is_independent(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            work, public, receipt = self.fixture(Path(tmp))
            with patch.object(driver, 'digest_file', side_effect=OSError('PRIVATE')):
                driver.collect(work, public, receipt)
            self.assertEqual(receipt['collectionObservations']['phases']['METADATA_COLLECTION']['errorCode'], 'EVIDENCE_IO_FAILED')
            self.assertTrue((public/'observed-artifacts.json').exists())
            self.check_safe(public, receipt)

    def test_classification_failure_does_not_suppress_cache(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            work, public, receipt = self.fixture(Path(tmp))
            with patch.object(driver, 'observe_failure', side_effect=ValueError('PRIVATE')):
                driver.collect(work, public, receipt)
            self.assertEqual(receipt['collectionObservations']['phases']['ERROR_CLASSIFICATION']['errorCode'], 'COLLECTION_PHASE_FAILED')
            self.assertTrue((public/'observed-artifacts.json').exists())
            self.check_safe(public, receipt)

    def test_partial_cache_keeps_valid_metadata_and_error_codes(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            work, public, receipt = self.fixture(Path(tmp))
            (work/'gradle-home/caches/modules-2/files-2.1/zPRIVATE=token').write_bytes(b'PRIVATE')
            driver.collect(work, public, receipt)
            self.assertEqual(receipt['cacheObservation']['status'], 'PARTIAL')
            self.assertFalse(receipt['cacheObservation']['cacheInventoryComplete'])
            self.assertEqual(receipt['cacheObservation']['processedFileCount'], 2)
            self.assertTrue((public/'verification-observations.json').exists())
            self.check_safe(public, receipt)

    def test_duplicate_evidence_never_overwritten_and_other_phases_continue(self):
        for name, phase in [('verification-observations.json','METADATA_COLLECTION'),
                            ('observed-artifacts.json','CACHE_COLLECTION')]:
            with self.subTest(name=name), tempfile.TemporaryDirectory(dir=HERE) as tmp:
                work, public, receipt = self.fixture(Path(tmp))
                (public/name).write_bytes(b'preserved')
                driver.collect(work, public, receipt)
                self.assertEqual((public/name).read_bytes(), b'preserved')
                self.assertEqual(receipt['collectionObservations']['phases'][phase]['errorCode'], 'EVIDENCE_ALREADY_EXISTS')
                self.assertIn('errorObservations', receipt)
                self.assertIn('cacheObservation', receipt)

    def test_exception_shape_is_not_an_allowlist(self):
        self.assertEqual(driver.collection_error(driver.ExecutionError('PRIVATE_TOKEN')), 'COLLECTION_PHASE_FAILED')

    def test_collection_interruption_keeps_all_fixed_stage_keys(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            work, public, receipt = self.fixture(Path(tmp))
            with patch.object(driver, 'collect_graph', side_effect=KeyboardInterrupt()):
                with self.assertRaises(KeyboardInterrupt): driver.collect(work, public, receipt)
            phases = receipt['collectionObservations']['phases']
            self.assertEqual(len(phases), 5)
            self.assertEqual(phases['GRAPH_COLLECTION']['status'], 'INTERRUPTED')
            self.assertEqual(phases['CACHE_COLLECTION']['status'], 'NOT_ENTERED')
            self.assertIsNone(receipt['stageTimings']['stages']['CACHE_COLLECTION']['elapsedMs'])

    def test_unreadable_log_is_rejected_not_absent_or_success(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            work, public, receipt = self.fixture(Path(tmp))
            observation = {'logStatus': 'UNREADABLE', 'inferredSignals': []}
            with patch.object(driver, 'observe_failure', return_value=observation):
                driver.collect(work, public, receipt)
            self.assertEqual(receipt['collectionObservations']['phases']['ERROR_CLASSIFICATION']['errorCode'], 'ERROR_LOG_REJECTED')
            self.assertTrue((public/'observed-artifacts.json').exists())
            self.assertIn('collectionCode', receipt)

    def test_active_or_failed_cleanup_writer_prevents_cache_read(self):
        for changes in ({'primaryExitObserved': False}, {'cleanupErrors': ['PROCESS_TREE_CLEANUP_TIMEOUT']},
                        {'outputReaderClosed': False}):
            with self.subTest(changes=changes), tempfile.TemporaryDirectory(dir=HERE) as tmp:
                work, public, receipt = self.fixture(Path(tmp))
                receipt['processes']['gradle'].update(changes)
                with patch.object(driver, 'collect_cache_inventory') as collect:
                    driver.collect(work, public, receipt)
                collect.assert_not_called()
                self.assertEqual(receipt['cacheObservation']['errorCode'], 'CACHE_WRITER_STOP_UNCONFIRMED')
                self.assertIsNone(receipt['cacheObservation']['cacheInventoryComplete'])

    def test_duplicate_graph_evidence_keeps_old_bytes_and_metadata(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            work, public, receipt = self.fixture(Path(tmp))
            (work/'output/runtime-graph.json').write_text('{}')
            (public/'runtime-graph.json').write_bytes(b'preserved')
            with patch.object(driver, 'validate_graph_receipt', return_value={}):
                driver.collect(work, public, receipt)
            self.assertEqual((public/'runtime-graph.json').read_bytes(), b'preserved')
            self.assertEqual(receipt['collectionObservations']['phases']['GRAPH_COLLECTION']['errorCode'], 'EVIDENCE_ALREADY_EXISTS')
            self.assertTrue((public/'verification-observations.json').exists())


class ProcessTimingAndHistory(unittest.TestCase):
    def test_fake_process_runtime_is_separate_from_reader_cleanup(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            proc = Mock(pid=123, stdout=io.BytesIO(b'fake'), returncode=0)
            proc.poll.return_value = 0
            with patch.object(driver.subprocess, 'Popen', return_value=proc), \
                    patch.object(driver.time, 'monotonic', side_effect=[10, 11, 15]):
                result = driver.run_private(['node.exe'], Path(tmp), {}, Path(tmp)/'fake.log', 99)
            self.assertEqual(result['processTiming']['elapsedMs'], 4000)
            self.assertEqual(result['processTiming']['status'], 'EXIT_OBSERVED')

    def test_launch_failure_is_not_a_zero_second_execution(self):
        with patch.object(driver.subprocess, 'Popen', side_effect=OSError('PRIVATE')):
            result = driver.run_private(['node.exe'], HERE, {}, HERE/'unused.log', driver.time.monotonic()+10)
        self.assertFalse(result['launched'])
        self.assertIsNone(result['processTiming']['elapsedMs'])
        self.assertNotIn('PRIVATE', json.dumps(result))

    def test_deadline_race_before_popen_records_no_launch(self):
        with patch.object(driver.subprocess, 'Popen') as launch, patch.object(driver.time, 'monotonic', return_value=2):
            result = driver.run_private(['node.exe'], HERE, {}, HERE/'unused.log', 1)
        launch.assert_not_called()
        self.assertFalse(result['launched'])
        self.assertEqual(result['code'], 'EXECUTION_DEADLINE')
        self.assertIsNone(result['processTiming']['elapsedMs'])

    def test_poll_interrupt_preserves_fixed_code_and_attempts_cleanup(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            proc = Mock(pid=123, stdout=io.BytesIO(b''), returncode=-1)
            proc.poll.side_effect = KeyboardInterrupt()
            with patch.object(driver.subprocess, 'Popen', return_value=proc), \
                    patch.object(driver.subprocess, 'run', return_value=Mock(returncode=0)) as cleanup:
                result = driver.run_private(['node.exe'], HERE, {'SystemRoot':'C:/Windows'}, Path(tmp)/'fake.log', driver.time.monotonic()+10)
            self.assertEqual(result['code'], 'PROCESS_INTERRUPTED')
            self.assertTrue(result['primaryExitObserved'])
            cleanup.assert_called_once()

    def test_cleanup_timeout_does_not_erase_original_deadline(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            proc = Mock(pid=123, stdout=io.BytesIO(b''), returncode=-1)
            proc.poll.return_value = None
            with patch.object(driver.subprocess, 'Popen', return_value=proc), \
                    patch.object(driver.subprocess, 'run', side_effect=driver.subprocess.TimeoutExpired('PRIVATE',15)), \
                    patch.object(driver.time, 'monotonic', side_effect=[0,0,2,2]):
                result = driver.run_private(['node.exe'], HERE, {'SystemRoot':'C:/Windows'}, Path(tmp)/'fake.log', 1)
            self.assertEqual(result['code'], 'EXECUTION_DEADLINE')
            self.assertEqual(result['cleanupErrors'], ['PROCESS_TREE_CLEANUP_TIMEOUT'])
            self.assertNotIn('PRIVATE', json.dumps(result))

    def test_reader_start_failure_after_launch_cleans_up_and_blocks_cache_writer_gate(self):
        for failure in (RuntimeError('PRIVATE'), KeyboardInterrupt()):
            with self.subTest(failure=type(failure).__name__):
                proc = Mock(pid=123, stdout=io.BytesIO(b''), returncode=-1)
                with patch.object(driver.subprocess, 'Popen', return_value=proc), \
                        patch.object(driver.subprocess, 'run', return_value=Mock(returncode=0)) as cleanup, \
                        patch.object(driver.threading.Thread, 'start', side_effect=failure):
                    result = driver.run_private(['node.exe'], HERE, {'SystemRoot':'C:/Windows'}, HERE/'unused.log', driver.time.monotonic()+10)
                self.assertTrue(result['launched'])
                self.assertTrue(result['cleanupAttempted'])
                self.assertFalse(result['outputReaderClosed'])
                self.assertIn(result['code'], ('PROCESS_LOG_IO_FAILED', 'PROCESS_INTERRUPTED'))
                self.assertNotIn('PRIVATE', json.dumps(result))
                cleanup.assert_called_once()

    def test_synthetic_orchestrator_records_stages_without_real_processes(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            code, receipt, calls, downloads = legacy.ExecutionContracts()._synthetic_run(Path(tmp))
        self.assertEqual(code, 0)
        for name in STAGES:
            self.assertEqual(receipt['stageTimings']['stages'][name]['status'], 'COMPLETED')
        self.assertEqual(receipt['gradleLaunchCount'], 1)  # mocked call only

    def test_early_tool_failure_leaves_download_npm_gradle_unentered(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            code, receipt, calls, downloads = legacy.ExecutionContracts()._synthetic_run(Path(tmp), node_version='v24.0.0')
        self.assertEqual(receipt['gradleLaunchCount'], 0)
        for name in STAGES[:3]:
            self.assertEqual(receipt['stageTimings']['stages'][name]['status'], 'NOT_ENTERED')
            self.assertIsNone(receipt['stageTimings']['stages'][name]['elapsedMs'])

    def test_hg02_evidence_does_not_acquire_retroactive_timings_or_module_cause(self):
        p = ROOT/'coordination/reports/RELEASE-004-HOSTED-GRAPH-02-EVIDENCE/execution-receipt.json'
        raw = p.read_bytes()
        # Git evidence is LF; Windows checkout may use CRLF.
        self.assertEqual(hashlib.sha256(raw.replace(b'\r\n', b'\n')).hexdigest(),
                         'ef068c7336c3d54a8bd46a90cdce25af61f15904e76f309ca182d92d5633e649')
        receipt = json.loads(raw)
        self.assertNotIn('stageTimings', receipt)
        self.assertNotIn('errorObservations', receipt)
        self.assertEqual(receipt['taskExecutionCount'], 0)
        self.assertEqual(receipt['gradleLaunchCount'], 1)
        self.assertEqual(receipt['failureClassifications'], ['NODE_AUTOLINKING_FAILED'])
        self.assertEqual(receipt['collectionCode'], 'COLLECTION_REJECTED')
        self.assertEqual(p.read_bytes(), raw)
