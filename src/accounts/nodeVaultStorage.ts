/** Node fixture/tool adapter only. Never imported by the mobile app. */
import Database from 'better-sqlite3';
import { closeSync, existsSync, fsyncSync, lstatSync, openSync, readFileSync, realpathSync, statSync, writeFileSync } from 'fs';
import { basename, dirname, isAbsolute, parse, resolve, relative } from 'path';
import { fileURLToPath } from 'url';
import { IDatabase } from '../data/databaseInterface';
import { NodeDatabaseAdapter } from '../data/nodeDatabase';
import { LocalAudioIdentity, VaultInitializationMarker } from './contracts';
import { LocalVaultRegistry } from './localVaultRegistry';

const unsafe = (path:string) => {
  try { const s=lstatSync(path); return !s.isFile() || s.isSymbolicLink() || s.nlink>1; }
  catch(error) {if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;return false;}
};
export class NodeVaultMarker implements VaultInitializationMarker {
  constructor(private readonly path:string) {}
  async read() {
    if(unsafe(this.path))throw Error('VAULT_MARKER_PATH_UNSAFE');
    if(!existsSync(this.path))return null;
    const value=JSON.parse(readFileSync(this.path,'utf8'));
    if(!value || Object.keys(value).length!==1 || typeof value.installationId!=='string')throw Error('VAULT_MARKER_INVALID');
    return value.installationId as string;
  }
  async writeOnce(installationId:string) {
    const fd=openSync(this.path,'wx',0o600);
    try{writeFileSync(fd,JSON.stringify({installationId}));fsyncSync(fd);}finally{closeSync(fd);}
    const parent=openSync(dirname(this.path),'r');try{fsyncSync(parent);}finally{closeSync(parent);}
  }
}
export async function openNodeVaultRegistry(root:string, learning:IDatabase, newId:()=>string) {
  if(!isAbsolute(root) || resolve(root)===parse(root).root || realpathSync(root)!==resolve(root))throw Error('VAULT_STORAGE_ROOT_UNSAFE');
  const registryPath=resolve(root,'verory_local_vaults_v1.db'), markerPath=resolve(root,'verory_local_vaults_v1.marker.json');
  if(['','-wal','-shm','-journal'].some(suffix=>unsafe(registryPath+suffix)) || unsafe(markerPath))throw Error('VAULT_STORAGE_PATH_UNSAFE');
  // Refuse even differently wrapped handles to the learning file.
  const paths=await learning.getAllAsync<{file:string}>('PRAGMA database_list');
  if(paths.some(p=>p.file && resolve(p.file)===registryPath))throw Error('VAULT_REGISTRY_NOT_ISOLATED');
  const marker=new NodeVaultMarker(markerPath);
  if(await marker.read()!==null && !existsSync(registryPath))throw Error('VAULT_REGISTRY_MISSING_OR_INTERRUPTED');
  const native=new Database(registryPath);
  try {
    native.pragma('foreign_keys=ON');native.pragma('synchronous=FULL');
    const registry=await LocalVaultRegistry.open(new NodeDatabaseAdapter(native),learning,marker,newId);
    return {registry,close:()=>native.close(),registryPath,markerPath};
  } catch(error) {native.close();throw error;}
}
/** Physical inode identity detects hard links; realpath detects symlink aliases.
 * Paths must stay in a single existing app-private fixture recordings root.
 */
export class NodeLocalAudioIdentity implements LocalAudioIdentity {
  #root:string;
  constructor(root:string) {
    if(!isAbsolute(root) || resolve(root)===parse(root).root || realpathSync(root)!==resolve(root))throw Error('VAULT_AUDIO_ROOT_UNSAFE');
    this.#root=resolve(root);
  }
  async identity(uri:string) {
    const url=new URL(uri);
    if(url.protocol!=='file:' || url.host || url.search || url.hash)throw Error('VAULT_AUDIO_PATH_UNSAFE');
    const requested=fileURLToPath(url);
    let file:string;
    try{file=realpathSync(requested);}catch(error){
      if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;
      // Only a proven absent leaf in an existing contained parent is harmless.
      // Missing/unsafe parents and escape paths remain quarantined.
      file=joinCanonicalParent(requested);
      const rel=relative(this.#root,file);
      if(!rel || rel==='..' || rel.startsWith('../') || isAbsolute(rel))throw Error('VAULT_AUDIO_PATH_UNSAFE');
      return 'absent:'+file;
    }
    const rel=relative(this.#root,file);
    if(!rel || rel==='..' || rel.startsWith('../') || isAbsolute(rel) || !basename(file))throw Error('VAULT_AUDIO_PATH_UNSAFE');
    // Preserve 64-bit file IDs: Number rounding can alias two distinct recordings.
    const s=statSync(file,{bigint:true});if(!s.isFile())throw Error('VAULT_AUDIO_NOT_FILE');
    return `inode:${s.dev}:${s.ino}`;
  }
  async isRecorded(uri:string) {return !(await this.identity(uri)).startsWith('absent:');}
}
const joinCanonicalParent=(file:string)=>resolve(realpathSync(dirname(file)),basename(file));
