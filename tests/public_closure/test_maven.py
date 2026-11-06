"""Synthetic-only Maven metadata regressions; no resolver, cache, or network."""
import sys
import unittest
from pathlib import Path
from xml.etree import ElementTree
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from aab88_public.maven import inspect_pom, MavenInspectionError, MAX_XML_BYTES


def dependency(name='auth', version='1.0', extra=''):
    version_xml = f'<version>{version}</version>' if version is not None else ''
    return (f'<dependency><groupId>example.public</groupId><artifactId>{name}</artifactId>'
            f'{version_xml}{extra}</dependency>')


def pom(body='', name='app', version='1.0', group='example.public'):
    return ('<project xmlns="http://maven.apache.org/POM/4.0.0"><modelVersion>4.0.0</modelVersion>'
            f'{"<groupId>" + group + "</groupId>" if group else ""}<artifactId>{name}</artifactId>'
            f'{"<version>" + version + "</version>" if version else ""}{body}</project>')


def bom_fixture():
    constraints = dependency('auth', '24.0.1') + ''.join(
        dependency(f'other-product-{i}', '1.0') for i in range(23))
    return pom('<dependencyManagement><dependencies>' + constraints +
               '</dependencies></dependencyManagement><dependencies>' +
               dependency('auth', '24.0.1') + '</dependencies>')


class LegacyRegressionTests(unittest.TestCase):
    def test_legacy_descendant_selector_mistakes_24_constraints_for_edges(self):
        # Equivalent to frozen Assert-PlayMavenClosure's .//*[local-name()='dependency'].
        root = ElementTree.fromstring(bom_fixture())
        legacy = [node for node in root.iter() if node.tag.rsplit('}', 1)[-1] == 'dependency']
        direct = root.findall('{*}dependencies/{*}dependency')
        self.assertEqual(len(legacy), 25)
        self.assertEqual(len(direct), 1)
        self.assertNotEqual(len(legacy), len(direct))

    def test_correct_inspector_has_one_auth_edge_and_24_separate_constraints(self):
        result = inspect_pom(bom_fixture())
        self.assertEqual(len(result['dependencyConstraints']), 24)
        self.assertEqual([d['coordinate'] for d in result['runtimeDependencies']],
                         ['example.public:auth:24.0.1'])
        self.assertEqual(len(result['dependencies']), 1)
        self.assertFalse(result['graphComplete'])


def parent_ref(name='parent', version='1.0', relative=''):
    return (f'<parent><groupId>example.public</groupId><artifactId>{name}</artifactId>'
            f'<version>{version}</version><relativePath>{relative}</relativePath></parent>')


def management(entries):
    return '<dependencyManagement><dependencies>' + entries + '</dependencies></dependencyManagement>'


def deps(entries):
    return '<dependencies>' + entries + '</dependencies>'


def exclusions(name='excluded'):
    return ('<exclusions><exclusion><groupId>example.public</groupId>'
            f'<artifactId>{name}</artifactId></exclusion></exclusions>')


class MavenInspectionTests(unittest.TestCase):
    def assert_code(self, code, text, documents=None):
        with self.assertRaises(MavenInspectionError) as caught:
            inspect_pom(text, public_documents=documents)
        self.assertEqual(caught.exception.code, code)
        self.assertEqual(str(caught.exception), code)

    def test_bom_only_is_constraints_not_runtime_edges_or_artifact_requirements(self):
        result = inspect_pom(pom('<packaging>pom</packaging>' + management(dependency())))
        self.assertEqual(result['packaging'], 'pom')
        self.assertEqual(result['dependencies'], [])
        self.assertEqual(len(result['dependencyConstraints']), 1)
        self.assertNotIn('artifacts', result)

    def test_imported_bom_constrains_auth_without_importing_other_products(self):
        bom = pom('<packaging>pom</packaging>' + management(
            dependency('auth', '24.0.1') + ''.join(dependency(f'product-{i}') for i in range(23))),
            name='public-bom', version='34.7.0')
        child = pom(management(dependency('public-bom', '34.7.0', '<type>pom</type><scope>import</scope>'))
                    + deps(dependency('auth', None)))
        result = inspect_pom(child, public_documents={'example.public:public-bom:34.7.0': bom})
        self.assertEqual(result['importedBoms'], ['example.public:public-bom:34.7.0'])
        self.assertEqual(len(result['dependencyConstraints']), 24)
        self.assertEqual([d['coordinate'] for d in result['runtimeDependencies']],
                         ['example.public:auth:24.0.1'])

    def test_parent_identity_properties_and_management_inherited(self):
        parent = pom('<packaging>pom</packaging><properties><library.version>2.0</library.version></properties>'
                     + management(dependency('auth', '${library.version}')),
                     name='parent', version='4.0')
        child = pom(parent_ref(version='4.0') + deps(dependency('auth', None)), group=None, version=None)
        result = inspect_pom(child, public_documents={'example.public:parent:4.0': parent})
        self.assertEqual(result['coordinate'], 'example.public:app:4.0')
        self.assertEqual(result['runtimeDependencies'][0]['version'], '2.0')

    def test_child_properties_and_local_management_override_inherited_constraints(self):
        parent = pom('<packaging>pom</packaging><properties><v>1.0</v></properties>'
                     + management(dependency('auth', '${v}')) + deps(dependency('auth', None)), name='parent')
        child = pom(parent_ref() + '<properties><v>2.0</v></properties>'
                    + management(dependency('auth', '3.0')))
        result = inspect_pom(child, public_documents={'example.public:parent:1.0': parent})
        self.assertEqual(result['dependencyConstraints'][0]['version'], '3.0')
        self.assertEqual(result['dependencies'][0]['version'], '3.0')

    def test_child_property_override_is_used_in_inherited_declaration(self):
        parent = pom('<packaging>pom</packaging><properties><v>1.0</v></properties>'
                     + deps(dependency('auth', '${v}')), name='parent')
        child = pom(parent_ref() + '<properties><v>2.0</v></properties>')
        self.assertEqual(inspect_pom(child, public_documents={'example.public:parent:1.0': parent})
                         ['dependencies'][0]['version'], '2.0')

    def test_child_direct_override_preserves_inherited_edge_exclusions(self):
        parent = pom('<packaging>pom</packaging>' + deps(dependency('auth', '1.0',
                     '<scope>runtime</scope>' + exclusions('first'))), name='parent')
        child = pom(parent_ref() + deps(dependency('auth', '2.0', exclusions('second'))
                    + dependency('first', '1.0')))
        result = inspect_pom(child, public_documents={'example.public:parent:1.0': parent})
        auth = result['dependencies'][0]
        self.assertEqual(auth['version'], '2.0')
        self.assertEqual(auth['scope'], 'runtime')
        self.assertEqual([e['artifactId'] for e in auth['exclusions']], ['first', 'second'])
        self.assertEqual(len(result['runtimeDependencies']), 2)  # no global removal of another direct edge

    def test_explicit_version_overrides_management_and_optional_is_not_promoted(self):
        result = inspect_pom(pom(management(dependency('auth', '1.0')) +
                    deps(dependency('auth', '2.0', '<optional>true</optional>'))))
        self.assertEqual(result['dependencies'][0]['version'], '2.0')
        self.assertTrue(result['runtimeDependencies'][0]['optional'])
        self.assertEqual(result['dependencyConstraints'][0]['version'], '1.0')

    def test_nonruntime_scopes_are_preserved_but_not_runtime_edges(self):
        result = inspect_pom(pom(deps(dependency('compile') + dependency('runtime', extra='<scope>runtime</scope>')
            + dependency('test', extra='<scope>test</scope>') + dependency('provided', extra='<scope>provided</scope>'))))
        self.assertEqual(len(result['dependencies']), 4)
        self.assertEqual([d['artifactId'] for d in result['runtimeDependencies']], ['compile', 'runtime'])

    def test_type_and_classifier_distinguish_declarations(self):
        result = inspect_pom(pom(deps(dependency('auth') +
            dependency('auth', extra='<type>test-jar</type><classifier>tests</classifier>'))))
        self.assertEqual(len(result['dependencies']), 2)
        self.assertEqual(result['dependencies'][1]['classifier'], 'tests')

    def test_missing_version_parent_and_bom_fail_closed(self):
        self.assert_code('UNRESOLVED_VERSION', pom(deps(dependency('auth', None))))
        self.assert_code('MISSING_PARENT_DOCUMENT', pom(parent_ref()))
        self.assert_code('MISSING_BOM_DOCUMENT', pom(management(
            dependency('bom', extra='<scope>import</scope><type>pom</type>'))))

    def test_public_document_identity_must_match_key(self):
        self.assert_code('DOCUMENT_IDENTITY_MISMATCH', pom(parent_ref()),
                         {'example.public:parent:1.0': pom('<packaging>pom</packaging>', name='wrong')})

    def test_parent_and_bom_cycles_are_rejected(self):
        a = pom('<packaging>pom</packaging>' + parent_ref('b'), name='a')
        b = pom('<packaging>pom</packaging>' + parent_ref('a'), name='b')
        self.assert_code('PARENT_OR_BOM_CYCLE', a, {'example.public:a:1.0': a, 'example.public:b:1.0': b})
        a = pom('<packaging>pom</packaging>' + management(dependency('b', extra='<type>pom</type><scope>import</scope>')), name='a')
        b = pom('<packaging>pom</packaging>' + management(dependency('a', extra='<type>pom</type><scope>import</scope>')), name='b')
        self.assert_code('PARENT_OR_BOM_CYCLE', a, {'example.public:a:1.0': a, 'example.public:b:1.0': b})

    def test_property_reference_cycle_unresolved_and_expansion_limit(self):
        self.assert_code('PROPERTY_CYCLE', pom('<properties><a>${b}</a><b>${a}</b></properties>'))
        self.assert_code('UNRESOLVED_PROPERTY', pom(deps(dependency('auth', '${missing}'))))
        chain = '<v0>x</v0>' + ''.join(f'<v{i}>' + ('${v' + str(i-1) + '}') * 2 + f'</v{i}>' for i in range(1, 12))
        self.assert_code('PROPERTY_EXPANSION_LIMIT', pom('<properties>' + chain + '</properties>'))

    def test_dynamic_versions_and_ambient_environment_are_rejected(self):
        for version in ('1.+', '[1,2)', 'LATEST', 'RELEASE', '1.0-SNAPSHOT', '${env.HOME}'):
            with self.subTest(version=version):
                code = 'UNRESOLVED_PROPERTY' if '${' in version else 'UNPINNED_VERSION'
                self.assert_code(code, pom(deps(dependency('auth', version))))

    def test_profiles_repositories_build_relocation_and_system_scope_are_unsupported(self):
        for body in ('<profiles/>', '<repositories/>', '<build/>',
                     '<distributionManagement><relocation/></distributionManagement>'):
            with self.subTest(body=body):
                self.assert_code('UNSUPPORTED_PROFILES' if 'profiles' in body else 'UNSUPPORTED_ELEMENT', pom(body))
        self.assert_code('UNSUPPORTED_SCOPE', pom(deps(dependency(extra='<scope>system</scope>'))))

    def test_doctype_entities_and_foreign_namespace_are_rejected(self):
        self.assert_code('XML_DTD_OR_ENTITY_FORBIDDEN', '<!DOCTYPE project SYSTEM "file:///never-read">' + pom())
        self.assert_code('XML_DTD_OR_ENTITY_FORBIDDEN', '<!DOCTYPE project [<!ENTITY x "x">]>' + pom())
        self.assert_code('FOREIGN_NAMESPACE', pom('<dependencies xmlns="urn:foreign"/>'))

    def test_duplicate_and_nested_dependency_locations_are_not_silently_accepted(self):
        self.assert_code('DUPLICATE_DEPENDENCY', pom(deps(dependency() + dependency())))
        self.assert_code('DUPLICATE_CONSTRAINT', pom(management(dependency() + dependency())))
        self.assert_code('UNSUPPORTED_DEPENDENCY_LOCATION', pom('<description>' + dependency() + '</description>'))

    def test_import_only_valid_in_management_and_ambiguous_imports_stop(self):
        self.assert_code('IMPORT_OUTSIDE_DEPENDENCY_MANAGEMENT', pom(deps(
            dependency('bom', extra='<type>pom</type><scope>import</scope>'))))
        self.assert_code('MULTIPLE_BOM_IMPORTS_UNSUPPORTED', pom(management(
            dependency('a', extra='<type>pom</type><scope>import</scope>') +
            dependency('b', extra='<type>pom</type><scope>import</scope>'))))

    def test_malformed_nontext_and_oversized_documents_have_fixed_errors(self):
        self.assert_code('XML_SIZE_LIMIT', ' ' * (MAX_XML_BYTES + 1))
        self.assert_code('MALFORMED_XML', '<project>')
        self.assert_code('MALFORMED_XML', '\ud800')
        self.assert_code('XML_TEXT_REQUIRED', b'<project/>')

    def test_no_files_network_or_parent_relative_path_lookup(self):
        parent = pom('<packaging>pom</packaging>', name='parent')
        with mock.patch('builtins.open', side_effect=AssertionError('file lookup forbidden')), \
             mock.patch('socket.create_connection', side_effect=AssertionError('network forbidden')):
            result = inspect_pom(pom(parent_ref(relative='../../not-used') + deps(dependency())),
                                 public_documents={'example.public:parent:1.0': parent})
        self.assertEqual(len(result['dependencies']), 1)

    def test_inherited_project_context_ambiguity_stops_instead_of_guessing(self):
        parent = pom('<packaging>pom</packaging>' + deps(dependency('auth', '${project.version}')), name='parent')
        self.assert_code('INHERITED_PROJECT_INTERPOLATION_UNSUPPORTED', pom(parent_ref(), version='2.0'),
                         {'example.public:parent:1.0': parent})

    def test_inherited_exclusion_project_context_cannot_use_child_identity(self):
        parent = pom('<packaging>pom</packaging>' + deps(dependency('auth', extra=(
            '<exclusions><exclusion><groupId>${project.groupId}</groupId>'
            '<artifactId>excluded</artifactId></exclusion></exclusions>'))), name='parent')
        self.assert_code('INHERITED_PROJECT_INTERPOLATION_UNSUPPORTED',
                         pom(parent_ref(), group='different.child'),
                         {'example.public:parent:1.0': parent})

    def test_inherited_property_indirection_cannot_hide_project_context(self):
        parent = pom('<packaging>pom</packaging><properties><v>${pom.version}</v></properties>'
                     + deps(dependency('auth', '${v}')), name='parent')
        self.assert_code('INHERITED_PROJECT_INTERPOLATION_UNSUPPORTED', pom(parent_ref(), version='2.0'),
                         {'example.public:parent:1.0': parent})


if __name__ == '__main__':
    unittest.main()
