import test from 'node:test'
import assert from 'node:assert/strict'
import {createLayoutResultMemory} from '../../src/application/layout/result-memory.mjs'
test('layout convergence memory is isolated per workspace and supports invalidation',()=>{
 const first=createLayoutResultMemory(),second=createLayoutResultMemory()
 first.remember('source:fill')
 assert.equal(first.matches('source:fill'),true)
 assert.equal(second.matches('source:fill'),false)
 first.clear();assert.equal(first.matches('source:fill'),false)
 assert.ok(Object.isFrozen(first))
})
