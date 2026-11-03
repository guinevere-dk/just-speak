require('../helpers/release003OfflineGuard.cjs');
import net from 'net';
import tls from 'tls';
import dns from 'dns';
import dgram from 'dgram';
import {execFileSync,spawn} from 'child_process';
test('synthetic test harness blocks direct outbound TCP/TLS/DNS/UDP and process escape before I/O',()=>{
 expect(()=>net.connect({host:'example.invalid',port:443})).toThrow('SYNTHETIC_EXTERNAL_IO_BLOCKED');
 expect(()=>tls.connect({host:'example.invalid',port:443})).toThrow('SYNTHETIC_EXTERNAL_IO_BLOCKED');
 expect(()=>dns.lookup('example.invalid',()=>{})).toThrow('SYNTHETIC_EXTERNAL_IO_BLOCKED');
 expect(()=>dgram.createSocket('udp4')).toThrow('SYNTHETIC_EXTERNAL_IO_BLOCKED');
 expect(()=>spawn('node',['-e','0'])).toThrow('SYNTHETIC_EXTERNAL_IO_BLOCKED');
 expect(()=>execFileSync('git',['status'])).toThrow('SYNTHETIC_EXTERNAL_IO_BLOCKED');
});
