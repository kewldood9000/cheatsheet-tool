import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {parseContent} from '../../src/domain/document/content-codec.mjs'
import {schema2,validateV2} from '../../src/domain/document/grouped-codec.mjs'
const read=name=>JSON.parse(fs.readFileSync(new URL('../../'+name,import.meta.url),'utf8'))
test('grouped schema exactly matches the existing generated schema and fixture',()=>{
 assert.deepEqual(schema2(),read('groups.schema.json'))
 const grouped=read('examples/op-amps.groups.json')
 assert.deepEqual(validateV2(grouped),grouped)
 assert.deepEqual(parseContent(JSON.stringify(grouped),()=>{throw Error('Grouped IDs must be preserved')}),grouped)
 const first=grouped.groups[0].boxes[0]
 first.elements[0].id=first.id
 assert.throws(()=>validateV2(grouped),/duplicate ID/)
})
test('legacy content keeps supplied IDs and assigns missing IDs through an explicit port',()=>{
 for(const name of ['circuit','signals','final']){
  const data=read('examples/'+name+'.cheatsheet.json')
  assert.deepEqual(parseContent(JSON.stringify(data),()=>{throw Error('Supplied IDs must be kept')}),data)
 }
 let n=0
 const parsed=parseContent('# Test\n[text]\nName: Example\nTest content',()=> 'generated'+ ++n)
 assert.equal(parsed.topics[0].id,'generated1')
 assert.deepEqual(parsed.topics[0].elements[0],{id:'generated2',type:'text',name:'Example',text:'Test content'})
 assert.throws(()=>parseContent('Unexpected line',()=> 'id'),/Unexpected line/)
 assert.throws(()=>parseContent(JSON.stringify({schemaVersion:'1.0',topics:[{id:'same',title:'A',elements:[{id:'same',type:'text',text:'B'}]}]}),()=> 'id'),/duplicate ID/)
})
