"""Synthetic, in-memory tests; never invoke Gradle, a shell, or the network."""
import hashlib
import unittest

from scripts.launch_recovery02.strict_policy import (
    PROBE_TASK, REQUIRED_PROPERTIES, REQUIRED_TOOL_FLAGS, TOOLCHAIN_PATH_FLAG,
    StrictPolicyError, validate_strict_policy,
)


NAMESPACE = 'https://schema.gradle.org/dependency-verification'
ARTIFACT = '<artifact name="plugin-1.2.3.jar"><sha256 value="' + 'a' * 64 + '"/></artifact>'
COMPONENT = '<component group="org.example" name="plugin" version="1.2.3">' + ARTIFACT + '</component>'


def xml(configuration=None, components=COMPONENT):
    configuration = configuration if configuration is not None else (
        '<verify-metadata>true</verify-metadata><verify-signatures>false</verify-signatures>')
    return ('<?xml version="1.0" encoding="UTF-8"?>'
            '<verification-metadata xmlns="' + NAMESPACE + '">'
            '<configuration>' + configuration + '</configuration>'
            '<components>' + components + '</components></verification-metadata>').encode()


def arguments():
    return ['--dependency-verification=strict', *REQUIRED_PROPERTIES,
            *REQUIRED_TOOL_FLAGS, PROBE_TASK]


class StrictPolicyTests(unittest.TestCase):
    def validate(self, data=None, argv=None, **options):
        data = xml() if data is None else data
        options.setdefault('expected_sha256', hashlib.sha256(data).hexdigest())
        options.setdefault('arguments', arguments() if argv is None else argv)
        return validate_strict_policy(data, **options)

    def rejected(self, data=None, argv=None, code=None, **options):
        with self.assertRaises(StrictPolicyError) as raised:
            self.validate(data, argv, **options)
        if code:
            self.assertEqual(str(raised.exception), code)
        self.assertRegex(str(raised.exception), r'^POLICY_[A-Z0-9_]+$')

    def test_valid_exact_policy_stays_inert_and_does_not_claim_readiness(self):
        result = self.validate()
        self.assertEqual(result['status'], 'POLICY_PREFLIGHT_ONLY')
        self.assertEqual(result['component_count'], 1)
        self.assertEqual(result['artifact_count'], 1)
        self.assertEqual(result['policy_sha256'], hashlib.sha256(xml()).hexdigest())
        for key in ('gradle_invoked', 'source_and_tools_verified',
                    'release_closure_verified', 'build_allowed', 'AAB_READY'):
            self.assertIs(result[key], False)

    def test_metadata_artifacts_and_optional_false_signature_flag(self):
        component = COMPONENT.replace(ARTIFACT, ARTIFACT + ARTIFACT.replace('.jar', '.pom'))
        result = self.validate(xml('<verify-metadata>true</verify-metadata>', component))
        self.assertEqual(result['artifact_count'], 2)
        self.assertEqual(result['metadata_artifact_count'], 1)

    def test_missing_bytes_and_wrong_pin(self):
        for value in (None, '', b'', 3):
            with self.subTest(value=value), self.assertRaisesRegex(
                    StrictPolicyError, '^POLICY_XML_REQUIRED$'):
                validate_strict_policy(value, expected_sha256='a' * 64, arguments=arguments())
        self.rejected(expected_sha256='0' * 64, code='POLICY_DIGEST_MISMATCH')
        for pin in (None, '', 'A' * 64, 'a' * 63):
            self.rejected(expected_sha256=pin, code='POLICY_PIN_INVALID')

    def test_xml_byte_limit(self):
        self.rejected(b' ' * (4 * 1024**2 + 1), code='POLICY_XML_LIMIT')

    def test_doctype_entities_and_external_entities_rejected_before_parsing(self):
        declarations = (
            b'<!DOCTYPE verification-metadata>',
            b'<!DOCTYPE verification-metadata [<!ENTITY x "replacement">]>',
            b'<!DOCTYPE verification-metadata SYSTEM "file:///SYNTHETIC_PRIVATE">',
            b'<!DOCTYPE verification-metadata [<!ENTITY x SYSTEM "https://example.invalid/x">]>',
            b'<!ENTITY x "replacement">',
            b'<!-- not part of accepted policy subset -->',
        )
        for declaration in declarations:
            with self.subTest(declaration=declaration):
                self.rejected(declaration + xml(), code='POLICY_XML_DECLARATION_FORBIDDEN')

    def test_utf16_entity_encoding_and_invalid_utf8_rejected(self):
        self.rejected(xml().decode().encode('utf-16'))
        self.rejected(b'\xff', code='POLICY_XML_ENCODING_INVALID')

    def test_processing_instruction_rejected(self):
        self.rejected(xml().replace(b'<configuration>', b'<?injected value?><configuration>'),
                      code='POLICY_XML_PROCESSING_INSTRUCTION_FORBIDDEN')

    def test_metadata_false_missing_or_duplicated_rejected(self):
        for configuration in ('<verify-metadata>false</verify-metadata>',
                              '<verify-signatures>false</verify-signatures>',
                              '<verify-metadata> true </verify-metadata>',
                              '<verify-metadata>true</verify-metadata>' * 2):
            with self.subTest(configuration=configuration):
                self.rejected(xml(configuration))

    def test_signature_trust_and_wildcard_exemptions_rejected(self):
        for extra in (
            '<trusted-artifacts><trust group=".*" regex="true"/></trusted-artifacts>',
            '<trusted-keys><trusted-key id="' + 'A' * 40 + '"/></trusted-keys>',
            '<ignored-keys/>', '<key-servers enabled="true"/>',
        ):
            with self.subTest(extra=extra):
                self.rejected(xml('<verify-metadata>true</verify-metadata>' + extra),
                              code='POLICY_EXEMPTION_FORBIDDEN')
        self.rejected(xml('<verify-metadata>true</verify-metadata>'
                          '<verify-signatures>true</verify-signatures>'),
                      code='POLICY_SIGNATURE_POLICY_UNSUPPORTED')

    def test_unknown_root_attributes_elements_and_namespace_spoof_rejected(self):
        for data in (
            xml().replace(b'<components>', b'<components enabled="false">'),
            xml().replace(b'</verification-metadata>', b'<trusted-artifacts/></verification-metadata>'),
            xml().replace(NAMESPACE.encode(), b'https://example.invalid/verification'),
            xml().replace(b'<sha256 ', b'<sha256 xmlns="" '),
            xml().replace(b'<configuration>', b'<configuration>unexpected'),
        ):
            with self.subTest(data=data):
                self.rejected(data)

    def test_empty_components_or_artifacts_rejected(self):
        self.rejected(xml(components=''), code='POLICY_COMPONENT_LIMIT')
        self.rejected(xml(components=COMPONENT.replace(ARTIFACT, '')),
                      code='POLICY_ARTIFACT_REQUIRED')

    def test_duplicate_components_artifacts_checksums_and_configuration_rejected(self):
        self.rejected(xml(components=COMPONENT * 2), code='POLICY_COMPONENT_DUPLICATE')
        self.rejected(xml(components=COMPONENT.replace(ARTIFACT, ARTIFACT * 2)),
                      code='POLICY_ARTIFACT_DUPLICATE')
        self.rejected(xml(components=COMPONENT.replace(ARTIFACT,
                      ARTIFACT + ARTIFACT.replace('plugin-', 'PLUGIN-'))),
                      code='POLICY_ARTIFACT_DUPLICATE')
        checksum = '<sha256 value="' + 'a' * 64 + '"/>'
        self.rejected(xml().replace(checksum.encode(), (checksum * 2).encode()),
                      code='POLICY_EXACT_SHA256_REQUIRED')
        self.rejected(xml().replace(b'</configuration>', b'</configuration><configuration/>'))

    def test_dynamic_snapshot_and_changing_coordinates_rejected(self):
        for version in ('1.+', '[1,2)', 'latest.release', 'latest.integration', 'RELEASE',
                        '1.2-SNAPSHOT', '1.2-snapshot', '*', '1/2', '../1'):
            with self.subTest(version=version):
                self.rejected(xml(components=COMPONENT.replace('version="1.2.3"',
                                                               'version="' + version + '"')))
        self.rejected(xml(components=COMPONENT.replace('<component ', '<component changing="true" ')))
        self.rejected(xml(components=COMPONENT.replace('group="org.example"', 'group="*"')))

    def test_artifact_paths_and_nonexact_checksums_rejected(self):
        for name in ('../plugin.jar', 'a/plugin.jar', 'a\\plugin.jar', '*', 'plugin.jar.'):
            with self.subTest(name=name):
                self.rejected(xml(components=COMPONENT.replace('plugin-1.2.3.jar', name)))
        for data in (
            xml().replace(b'sha256', b'sha1'),
            xml().replace(b'a' * 64, b'A' * 64),
            xml().replace(b'a' * 64, b'a' * 63),
            xml().replace(b'</artifact>', b'<also-trust value="anything"/></artifact>'),
            xml().replace(b'<sha256 ', b'<sha256 origin="observed-only" '),
        ):
            self.rejected(data)

    def test_pinned_schema_location_is_optional_but_not_arbitrary(self):
        data = xml().replace(b'<verification-metadata ', (
            '<verification-metadata xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
            'xsi:schemaLocation="' + NAMESPACE + ' ' + NAMESPACE
            + '/dependency-verification-1.3.xsd" ').encode())
        self.validate(data)
        self.rejected(data.replace(b'dependency-verification-1.3.xsd', b'other.xsd'),
                      code='POLICY_XML_SCHEMA_INVALID')

    def test_writer_export_and_verification_relaxation_flags_rejected(self):
        for tail in (
            ['--write-verification-metadata', 'sha256,pgp'],
            ['--write-verification-metadata=sha256'], ['-M', 'sha256'], ['-Msha256'],
            ['--export-keys'], ['--dependency-verification=off'],
            ['--dependency-verification=lenient'], ['--dependency-verification', 'off'],
            ['-F', 'off'], ['--dry-run'], ['--scan'],
        ):
            with self.subTest(tail=tail):
                self.rejected(argv=arguments() + tail)

    def test_exact_task_and_all_exact_properties_required(self):
        for task in (':app:bundleInternalPlayRelease', ':app:tasks', 'veroryPublicClosureProbe'):
            self.rejected(argv=arguments()[:-1] + [task])
        self.rejected(argv=arguments()[:-1], code='POLICY_EXACT_GRAPH_REQUEST_REQUIRED')
        self.rejected(argv=arguments() + [PROBE_TASK], code='POLICY_ARGUMENT_DUPLICATE')
        self.rejected(argv=arguments() + [':app:bundleInternalPlayRelease'])
        for property_argument in REQUIRED_PROPERTIES:
            with self.subTest(property_argument=property_argument):
                self.rejected(argv=[a for a in arguments() if a != property_argument],
                              code='POLICY_EXACT_GRAPH_REQUEST_REQUIRED')
                self.rejected(argv=arguments() + [property_argument],
                              code='POLICY_ARGUMENT_DUPLICATE')
        self.rejected(argv=[a.replace('VersionCode=88', 'VersionCode=89') for a in arguments()])
        self.rejected(argv=arguments() + ['-PveroryPublicClosureProbe=false'])

    def test_missing_or_duplicated_strict_rejected(self):
        self.rejected(argv=arguments()[1:], code='POLICY_STRICT_MODE_REQUIRED')
        self.rejected(argv=arguments() + ['--dependency-verification', 'strict'],
                      code='POLICY_ARGUMENT_DUPLICATE')
        self.validate(argv=['--dependency-verification', 'strict', *arguments()[1:]])

    def test_init_script_and_system_property_injections_rejected(self):
        for tail in (
            ['--init-script', 'C:/synthetic/evil.gradle'],
            ['--init-script=C:/synthetic/evil.gradle'], ['-I', 'evil.gradle'],
            ['-Ievil.gradle'], ['--settings-file', 'evil.settings.gradle'],
            ['--build-file=evil.gradle'], ['-Dorg.gradle.jvmargs=-javaagent:evil.jar'],
            ['-Dorg.gradle.dependency.verification=off'], ['--'],
        ):
            with self.subTest(tail=tail):
                self.rejected(argv=arguments() + tail)

    def test_only_explicit_bound_paths_allowed_and_all_must_appear(self):
        paths = {
            '--project-dir': 'C:/synthetic/source/android',
            '--gradle-user-home': 'C:/synthetic/gradle-home',
            '--project-cache-dir': 'C:/synthetic/project-cache',
            '--init-script': 'C:/synthetic/probe.init.gradle',
            '-Duser.home': 'C:/synthetic/home',
        }
        extras = []
        for key, value in paths.items():
            extras += [key + '=' + value] if key.startswith('-D') else [key, value]
        self.validate(argv=arguments() + extras, expected_path_arguments=paths)
        self.rejected(argv=arguments() + extras, expected_path_arguments={})
        self.rejected(argv=arguments(), expected_path_arguments=paths,
                      code='POLICY_PATH_BINDING_MISMATCH')
        self.rejected(argv=arguments() + extras + ['--init-script', paths['--init-script']],
                      expected_path_arguments=paths, code='POLICY_ARGUMENT_DUPLICATE')
        self.rejected(argv=arguments() + extras[:-1] + ['-Duser.home=C:/elsewhere'],
                      expected_path_arguments=paths, code='POLICY_PATH_BINDING_MISMATCH')
        self.rejected(argv=arguments() + ['--init-script'], expected_path_arguments={
            '--init-script': 'C:/synthetic/probe.init.gradle'}, code='POLICY_PATH_BINDING_MISMATCH')

    def test_invalid_path_bindings_and_argument_types_rejected(self):
        for paths in ([], {'--unknown-option': 'x'}, {'--init-script': None},
                      {'--init-script': 'secret\nline'},
                      {'--init-script': '--write-verification-metadata=sha256'},
                      {'--init-script': 'relative/probe.gradle'},
                      {'--init-script': 'C:/synthetic/../elsewhere/probe.gradle'},
                      {'--init-script': '//server/share/probe.gradle'}):
            self.rejected(expected_path_arguments=paths, code='POLICY_PATH_BINDING_INVALID')
        for argv in ('--dependency-verification=strict', [], [None], ['x\x00y'],
                     ['x\ny'], ['x'] * 129):
            self.rejected(argv=argv, code='POLICY_ARGUMENTS_INVALID')

    def test_safe_flags_optional_and_duplicates_rejected(self):
        self.validate(argv=arguments() + [
            '--no-daemon', '--no-configuration-cache', '--no-build-cache',
            '--console=plain', '--max-workers=2'])
        self.rejected(argv=arguments() + ['--no-daemon', '--no-daemon'],
                      code='POLICY_ARGUMENT_DUPLICATE')
        self.rejected(argv=arguments() + ['-Dorg.gradle.project.android.builder.sdkDownload=true'])

    def test_all_tool_download_guards_required_and_false_only(self):
        for flag in REQUIRED_TOOL_FLAGS:
            with self.subTest(flag=flag):
                self.rejected(argv=[arg for arg in arguments() if arg != flag],
                              code='POLICY_TOOL_DOWNLOAD_GUARDS_REQUIRED')
                self.rejected(argv=[arg.replace(flag, flag.replace('=false', '=true'))
                                    for arg in arguments()])
                self.rejected(argv=arguments() + [flag], code='POLICY_ARGUMENT_DUPLICATE')
        # -P toolchain aliases are deprecated in 9.3.1; the candidate contract
        # deliberately supports the documented -D form only.
        for alias in (
            '-Porg.gradle.java.installations.auto-download=false',
            '-Porg.gradle.java.installations.auto-detect=false',
            '-Dorg.gradle.project.android.builder.sdkDownload=false',
        ):
            self.rejected(argv=arguments() + [alias], code='POLICY_ARGUMENT_FORBIDDEN')

    def test_bound_jdk_paths_support_one_or_two_absolute_installations(self):
        for value in (
            'C:/synthetic/jdk17',
            'C:/Program Files/Java/jdk17,C:/Program Files/Java/jdk21',
            '/synthetic/jdk17,/synthetic/jdk21',
        ):
            with self.subTest(value=value):
                self.validate(argv=arguments() + [TOOLCHAIN_PATH_FLAG + '=' + value],
                              expected_path_arguments={TOOLCHAIN_PATH_FLAG: value})
        self.rejected(argv=arguments() + [TOOLCHAIN_PATH_FLAG + '=C:/synthetic/jdk17'],
                      expected_path_arguments={TOOLCHAIN_PATH_FLAG: 'C:/synthetic/jdk21'},
                      code='POLICY_PATH_BINDING_MISMATCH')
        self.rejected(argv=arguments() + ['-Porg.gradle.java.installations.paths=C:/synthetic/jdk17'],
                      code='POLICY_ARGUMENT_FORBIDDEN')

    def test_bound_jdk_lists_reject_empty_relative_duplicate_and_quoted_entries(self):
        for value in (
            '', 'C:/synthetic/jdk17,', ',C:/synthetic/jdk17',
            'C:/synthetic/jdk17,,C:/synthetic/jdk21',
            'C:/synthetic/jdk17,relative/jdk21',
            'C:/synthetic/jdk17,C:/SYNTHETIC/JDK17',
            'C:/synthetic/jdk17, C:/synthetic/jdk21',
            'C:/synthetic/jdk17,C:/synthetic/../elsewhere/jdk21',
            'C:/synthetic/jdk17,--init-script=evil.gradle',
            '"C:/Program Files/Java/jdk17,C:/Program Files/Java/jdk21"',
            ','.join('C:/synthetic/jdk' + str(index) for index in range(5)),
        ):
            with self.subTest(value=value):
                self.rejected(expected_path_arguments={TOOLCHAIN_PATH_FLAG: value},
                              code='POLICY_PATH_BINDING_INVALID')
        self.rejected(expected_path_arguments={'--init-script': 'C:/probe.gradle,C:/evil.gradle'},
                      code='POLICY_PATH_BINDING_INVALID')

    def test_reviewed_repository_pair_requires_exact_explicit_allowlist(self):
        key = ('org.example', 'plugin', '1.2.3', 'plugin-1.2.3.jar')
        first, second = 'a' * 64, 'b' * 64
        data = xml().replace(('<sha256 value="' + first + '"/>').encode(),
                             ('<sha256 value="' + first + '"><also-trust value="' + second + '"/></sha256>').encode())
        self.rejected(data, code='POLICY_EXACT_SHA256_REQUIRED')
        result = self.validate(data, reviewed_hash_alternatives={key: {first, second}})
        self.assertEqual(result['reviewed_hash_alternative_count'], 1)
        self.rejected(data, reviewed_hash_alternatives={key: {first, 'c' * 64}},
                      code='POLICY_REVIEWED_ALTERNATIVES_MISMATCH')
        self.rejected(xml(), reviewed_hash_alternatives={key: {first, second}},
                      code='POLICY_REVIEWED_ALTERNATIVES_MISMATCH')
        self.rejected(data.replace(b'</sha256>', ('<also-trust value="' + 'c' * 64 + '"/></sha256>').encode()),
                      reviewed_hash_alternatives={key: {first, second}},
                      code='POLICY_REVIEWED_ALTERNATIVES_MISMATCH')

    def test_reviewed_alternative_map_invalid_or_unused_fails_closed(self):
        key = ('org.example', 'plugin', '1.2.3', 'plugin-1.2.3.jar')
        for value in [[], {key: ['a' * 64, 'a' * 64]}, {key: ['a' * 64]},
                      {key: ['a' * 64, 'b' * 64, 'c' * 64]}, {'wildcard': ['a' * 64, 'b' * 64]}]:
            self.rejected(reviewed_hash_alternatives=value, code='POLICY_REVIEWED_ALTERNATIVES_INVALID')
        absent = ('org.example', 'absent', '1.2.3', 'absent-1.2.3.jar')
        self.rejected(reviewed_hash_alternatives={absent: ['a' * 64, 'b' * 64]},
                      code='POLICY_REVIEWED_ALTERNATIVES_UNUSED')

    def test_arguments_digest_binds_exact_argv(self):
        first = self.validate()
        second = self.validate(argv=arguments() + ['--no-daemon'])
        self.assertNotEqual(first['arguments_sha256'], second['arguments_sha256'])
        self.assertEqual(first['policy_sha256'], second['policy_sha256'])


if __name__ == '__main__':
    unittest.main()
