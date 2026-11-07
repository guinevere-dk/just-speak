"""Public-only preflight candidate, explicitly separate from frozen PS runner.

    Inspect actual bytes, then keep missing selection/tool closure blocked.
    No review labels, synthetic graphs or successful downloads grant Build.
"""
import hashlib
import json
from scripts.aab88_public.inputs import read_public_file, attest_npm_archive
from scripts.aab88_public.maven import inspect_pom, MavenInspectionError
from scripts.aab88_public.graph import inspect_module, GraphInspectionError
from .validator import validate_inventory, Rejected


def classify_lock(lock):
    packages={k:v for k,v in lock['packages'].items() if k}
    known={'node_modules/react-native','node_modules/@react-native/gradle-plugin'}
    def compatible(values,target):
        if not values:return True
        positive=[v for v in values if not v.startswith('!')]
        return '!'+target not in values and (not positive or target in positive)
    unique={(v.get('resolved'),v.get('integrity')) for v in packages.values()}
    known_pairs={(packages[k]['resolved'],packages[k]['integrity']) for k in known}
    return {'locations':len(packages),'uniqueArchives':len(unique),
        'attestedArchiveLocations':sorted(known),'unattestedLocations':len(packages)-len(known),
        'unattestedUniqueArchives':len(unique-known_pairs),
        'windowsX64IncompatibleOptional':[k for k,v in packages.items() if v.get('optional') and
             not (compatible(v.get('os'),'win32') and compatible(v.get('cpu'),'x64'))],
        'installScriptLocations':[k for k,v in packages.items() if v.get('hasInstallScript')],
        'lifecycleExecuted':False,'platformFilteringApplied':False}


def metadata(pom, module=None, selected_variant=None, documents=None):
    try:
        return _metadata(pom,module,selected_variant,documents)
    except (MavenInspectionError,GraphInspectionError) as error:
        raise Rejected('PUBLIC_METADATA_'+error.code) from None
    except Exception:
        raise Rejected('PUBLIC_METADATA_REJECTED') from None


def _metadata(pom, module=None, selected_variant=None, documents=None):
    model=inspect_pom(pom.decode('utf-8'),public_documents=documents or {})
    selected=inspect_module(module,selected_variant=selected_variant) if module is not None else None
    return {'status':'SELECTION_UNVERIFIED','pom':model,'publishedVariant':selected,
            'runtimeEdges':len(model['runtimeDependencies']),
            'managedConstraints':len(model['dependencyConstraints']),
            'pomOnlyPublication':model['packaging']=='pom',
            'actualSelectionProven':False,'AAB_READY':False}


def inspect(root, raw, digest, trusted):
    inventory=validate_inventory(root,raw,digest,trusted)
    lock=json.loads(read_public_file(root,'metadata/package-lock.json',max_bytes=8*1024*1024))
    attested=[]
    for location,archive in [('node_modules/react-native','archives/react-native-0.86.3.tgz'),
                             ('node_modules/@react-native/gradle-plugin','archives/gradle-plugin-0.86.3.tgz')]:
        entry=lock['packages'][location]
        attested.append(attest_npm_archive(read_public_file(root,archive),resolved_url=entry['resolved'],
            integrity=entry['integrity'],package_name=location.removeprefix('node_modules/'),version=entry['version']))
    bom=metadata(read_public_file(root,'metadata/firebase-bom-34.7.0.pom'))
    # This candidate cannot authorize a build or mint reviewed execution input.
    # A future, externally reviewed actual selection/trust contract is required.
    return {'status':'BLOCKED_RELEASE_SELECTION','selectionStatus':'SELECTION_UNVERIFIED',
            'inventory':inventory,'npmAttestations':attested,'bom':bom,
            'nodeClassification':classify_lock(lock),
            'toolchainTrust':'NOT_ATTESTED','installedNodeClosure':'NOT_ATTESTED',
            'reviewedManifestEmitted':False,'buildAllowed':False,'AAB_READY':False}


def build(*args,**kwargs):
    return {'status':'NO_GO_UNREVIEWED_CANDIDATE','buildAllowed':False,'AAB_READY':False}
