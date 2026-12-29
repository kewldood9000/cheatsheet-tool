import { createRequire } from 'node:module'
import path from 'node:path'

const require=createRequire(import.meta.url)

// Normal development must use project's pinned parser packages. The explicitly
// selected local adapter is only for tests in the restricted Codex environment.
export function loadParser({localParser=false}={}){
 if(!localParser){
   try{
     const manifest=require('../../package.json'),lock=require('../../package-lock.json')
     if(process.version!=='v'+manifest.engines.node)throw Error('Node version must match the pinned development version.')
     for(const name of ['@babel/parser','@babel/traverse']){
       const expected=manifest.devDependencies[name]
       if(lock.packages[''].devDependencies[name]!==expected||lock.packages['node_modules/'+name]?.version!==expected||
         require(name+'/package.json').version!==expected)throw Error('Parser dependency does not match the committed lockfile: '+name)
     }
     const parser=require('@babel/parser'),traverse=require('@babel/traverse').default
     return {
       name:'@babel/parser '+require('@babel/parser/package.json').version+
         ' / @babel/traverse '+require('@babel/traverse/package.json').version,
       provisional:false,
       parse:(source,filename)=>parser.parse(source,{sourceType:'module',sourceFilename:filename}),
       traverse
     }
   }catch(error){
     throw new Error('Pinned parser validation unavailable: '+error.message+'. Install the committed development lockfile, or explicitly use --local-parser for provisional local verification.',{cause:error})
   }
 }
 const runtimeModules=path.resolve(process.execPath,'../../../node/node_modules')
 const roots=[path.join(runtimeModules,'playwright')]
 try{roots.unshift(path.dirname(require.resolve('playwright/package.json')))}catch{}
 for(const root of new Set(roots)){
   try{
     const version=require(path.join(root,'package.json')).version
     const {babelParse,traverse}=require(path.join(root,'lib/transform/babelBundle.js'))
     if(typeof babelParse!=='function'||typeof traverse!=='function')continue
     return {
       name:'Playwright '+version+' bundled Babel (provisional local parser)',
       provisional:true,
       parse:(source,filename)=>babelParse(source,filename,true),
       traverse
     }
   }catch{}
 }
 throw new Error('The optional local Playwright parser is not available.')
}
