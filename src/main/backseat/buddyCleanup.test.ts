import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {mkdir,mkdtemp,readFile,readdir,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {_setUserDataOverride,paths} from '../paths';
import {cleanBuddyArtifacts} from './buddyCleanup';
import {createBackseatLog} from './backseatLog';
import {readPoeCheckpoint,writePoeCheckpoint} from './buddyStore';

vi.mock('electron',()=>({app:{getPath:()=>{throw Error('Use isolated data only');}}}));
let root:string;
const stamp='2026-12-13T10-00-00-100Z.log';
const header='[10:00:00.100] [backseat] Buddy session\n';
beforeEach(async()=>{
  root=await mkdtemp(path.join(tmpdir(),'sei-buddy-cleanup-'));
  _setUserDataOverride(root);
});
afterEach(async()=>{
  _setUserDataOverride(null);
  if(path.dirname(root)!==path.resolve(tmpdir())||!path.basename(root).startsWith('sei-buddy-cleanup-'))throw Error('Unexpected test directory');
  await rm(root,{recursive:true,force:true});
});

describe('Buddy diagnostic retention',()=>{
  it('only removes signed companion traces and exact debug grids',async()=>{
    const logs=paths.logsDir(),grids=path.join(root,'backseat-debug');
    await mkdir(logs);await mkdir(grids);
    const mine='backseat-ice-'+stamp;
    const keep=['backseat-ice-2-'+stamp,'backseat-other-'+stamp,'updater.log','backseat-ice-personal.log'];
    for(const name of [mine,...keep])await writeFile(path.join(logs,name),header);
    const regular=mine.replace('100Z','101Z');
    await writeFile(path.join(logs,regular),'[10:00:00.101] [backseat] session start: normal');
    for(const name of ['grid-user-latest.jpg','my-run.jpg','grid-user-latest.jpg.backup'])await writeFile(path.join(grids,name),'test');
    const clip=path.join(paths.profileRoot(),'clips','ice','run.webm');
    await mkdir(path.dirname(clip),{recursive:true});await writeFile(clip,'keep');
    await cleanBuddyArtifacts(root,'ice',false);
    expect((await readdir(logs)).sort()).toEqual([...keep,regular].sort());
    expect(await readdir(grids)).toHaveLength(3);
    await cleanBuddyArtifacts(root,'ice',true);
    await cleanBuddyArtifacts(root,'ice',true);
    expect((await readdir(grids)).sort()).toEqual(['grid-user-latest.jpg.backup','my-run.jpg']);
    expect(await readFile(clip,'utf8')).toBe('keep');
  });
  it('skips linked folders and never traverses a directory named like a trace',async()=>{
    const other=path.join(root,'other');
    await mkdir(other);
    await writeFile(path.join(other,'grid-user-latest.jpg'),'keep');
    await symlink(other,path.join(root,'backseat-debug'),process.platform==='win32'?'junction':'dir');
    const nested=path.join(paths.logsDir(),'backseat-ice-'+stamp);
    await mkdir(nested,{recursive:true});
    await writeFile(path.join(nested,'data'),header);
    await cleanBuddyArtifacts(root,'ice',true);
    expect(await readFile(path.join(other,'grid-user-latest.jpg'),'utf8')).toBe('keep');
    expect(await readdir(nested)).toEqual(['data']);
  });
  it('keeps the console live without a Buddy file and preserves normal log routing',async()=>{
    const send=vi.fn();
    const buddy=await createBackseatLog('ice',send,true);
    for(let i=0;i<1200;i++)buddy.line('Buddy trace '+i);
    await buddy.close();
    expect(send).toHaveBeenCalled();
    expect(await readdir(root)).toEqual([]);
    const regular=await createBackseatLog('other',send);
    regular.line('regular session');
    await regular.close();
    const files=await readdir(paths.logsDir());
    expect(files).toHaveLength(1);
    expect(await readFile(path.join(paths.logsDir(),files[0]),'utf8')).toContain('regular session');
  });
  it('keeps a single bounded field checkpoint per profile, excluding raw input and towns',async()=>{
    const point={zone:'Hunting Grounds',act:1,seenAt:1,raw:'ignored'};
    const last={zone:'Ogham Farmlands',act:1,seenAt:2};
    await Promise.all([writePoeCheckpoint('ice','ranger',point),writePoeCheckpoint('ice','ranger',last)]);
    expect(await readPoeCheckpoint('ice','ranger')).toEqual(last);
    expect(await readPoeCheckpoint('ice','other')).toBeUndefined();
    expect(await readPoeCheckpoint('other','ranger')).toBeUndefined();
    expect(()=>writePoeCheckpoint('ice','ranger',{...last,zone:'Clearfell Encampment'})).toThrow();
    expect(()=>writePoeCheckpoint('ice','../other',last)).toThrow();
    await writePoeCheckpoint('ice','ranger',point);
    const dir=path.join(paths.profileRoot(),'buddy');
    const files=await readdir(dir);
    expect(files).toHaveLength(1);
    const body=await readFile(path.join(dir,files[0]),'utf8');
    expect(body.length).toBeLessThan(150);
    expect(JSON.parse(body)).toEqual({zone:point.zone,act:1,seenAt:1});
  });
});
