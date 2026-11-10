// Fixture-only generator: no user input, network, installation, or server runtime use.
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const dir=__dirname, hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const bin=process.argv[2]; if(!bin||!path.isAbsolute(bin))throw Error('EXPLICIT_EXISTING_TOOL_DIRECTORY_REQUIRED');
function run(exe,args){const r=cp.spawnSync(path.join(bin,exe),args,{encoding:'utf8',timeout:30000,maxBuffer:1024*1024,windowsHide:true});
if(r.error||r.status!==0)throw Error('FIXTURE_TOOL_FAILED: '+String(r.status));return {exit:r.status,stdout:r.stdout,stderr:r.stderr};}
const out=path.join(dir,'tone-250ms.m4a');if(fs.existsSync(out))throw Error('PRESERVE_EXISTING_FIXTURE');
const args=['-nostdin','-hide_banner','-loglevel','error','-n','-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=0.25','-map','0:a:0','-c:a','aac','-b:a','64k','-ac','1','-map_metadata','-1','-use_editlist','0','-f','ipod',out];
const encode=run('ffmpeg.exe',args);
const probe=run('ffprobe.exe',['-v','error','-protocol_whitelist','file','-show_entries','stream=index,codec_name,codec_type,profile,sample_rate,channels,time_base,duration_ts,duration,nb_frames:packet=pts,duration,size,pos:format=size,duration','-show_packets','-of','json',out]);
const decode=run('ffmpeg.exe',['-nostdin','-hide_banner','-v','error','-xerror','-err_detect','explode','-protocol_whitelist','file','-i',out,'-map','0:a:0','-c:a','pcm_s16le','-f','framemd5','-']);
const receipt={schema:1,evidence:'LOCAL_SYNTHETIC_FIXTURE_DECODE',toolVersion:'8.1.1-full_build-www.gyan.dev',
 tools:['ffmpeg.exe','ffprobe.exe'].map(name=>({name,sha256:hash(fs.readFileSync(path.join(bin,name)))})),
 fixture:{path:'tests/fixtures/capacity16/tone-250ms.m4a',bytes:fs.statSync(out).size,sha256:hash(fs.readFileSync(out))},
 encoder:'FFmpeg native AAC',source:'mathematical 440Hz sine; no recording or third-party media',encodeExit:encode.exit,
 probeExit:probe.exit,probe:JSON.parse(probe.stdout),decodeExit:decode.exit,decodeFrameMd5:decode.stdout,
 trust:'Existing WinGet Gyan installation; local executable hashes are observations, not independently verified distributor executable checksums.'};
fs.writeFileSync(path.join(dir,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify({fixture:receipt.fixture,streams:receipt.probe.streams,packets:receipt.probe.packets.length,decodeExit:decode.exit}));
