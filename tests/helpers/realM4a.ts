import {readFileSync} from 'fs';
import {join} from 'path';
export const realM4a = (): Buffer => readFileSync(join(__dirname,'../fixtures/capacity16/tone-250ms.m4a'));
export function box(kind: string, payload: Buffer = Buffer.alloc(0)) {
  const head = Buffer.alloc(8); head.writeUInt32BE(payload.length+8); head.write(kind,4,4,'latin1');return Buffer.concat([head,payload]);
}
export function locate(bytes: Buffer, kind: string) {
  const offset=bytes.indexOf(Buffer.from(kind,'latin1')); if(offset<4)throw Error('TEST_BOX_MISSING');return offset+4;
}
// Test-only recursive reconstruction. Never evidence for codec decoding.
export function rewrite(bytes: Buffer, target: string, change: (payload: Buffer) => Buffer, replacementKind=target): Buffer {
  const output: Buffer[]=[];
  for(let p=0;p<bytes.length;) {
    const size=bytes.readUInt32BE(p),kind=bytes.toString('latin1',p+4,p+8);
    let payload: Buffer=Buffer.from(bytes.subarray(p+8,p+size));
    if(kind===target)payload=change(payload);
    else if(['moov','trak','mdia','minf','stbl','dinf'].includes(kind))payload=rewrite(payload,target,change,replacementKind);
    output.push(box(kind===target?replacementKind:kind,payload));p+=size;
  }
  return Buffer.concat(output);
}
export function u32s(...values: number[]) {const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeUInt32BE(v,i*4));return b;}
export function timelineM4a(milliseconds: number, rate = 48000) {
  const ticks=milliseconds*(rate/1000),count=Math.ceil(ticks/1024),last=ticks-(count-1)*1024;
  const base=realM4a(),p=locate(base,'mdat'),size=base.readUInt32BE(locate(base,'stsz')+12);
  const packet=base.subarray(p,p+size);
  let b=rewrite(base,'mdat',()=>Buffer.concat(Array.from({length:count},()=>packet)));
  b=rewrite(b,'mdhd',data=>{data.writeUInt32BE(rate,12);data.writeUInt32BE(ticks,16);return data;});
  b=rewrite(b,'stts',()=>last===1024?u32s(0,1,count,1024):u32s(0,2,count-1,1024,1,last));
  b=rewrite(b,'stsz',()=>u32s(0,size,count));
  b=rewrite(b,'stsc',()=>u32s(0,1,1,count,1));
  b=rewrite(b,'sbgp',data=>{data.writeUInt32BE(count,12);return data;});
  if(rate!==48000){
    if(rate!==32000)throw Error('TEST_RATE_UNSUPPORTED');
    b.writeUInt32BE(rate*65536,locate(b,'mp4a')+24);
    const config=b.indexOf(Buffer.from('118856e500','hex'));b.writeUInt16BE(0x1288,config);
  }
  return b;
}
