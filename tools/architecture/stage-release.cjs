// Development-only staging utility. Copies only the exact hosted runtime asset
// allowlist, with no build step and no modifications to the repository.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {runtimeAssets}=require('../../tests/browser/static-app.cjs')
const root=path.resolve(__dirname,'../..')
function hash(file){return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}
function inside(parent,child){const relative=path.relative(parent,child);return relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative))}
function stageRelease(output){
 if(!output)throw Error('Specify a new output directory outside the source tree.')
 output=path.resolve(output)
 const parent=fs.realpathSync(path.dirname(output)),destination=path.join(parent,path.basename(output))
 if(inside(fs.realpathSync(root),destination)||inside(destination,root))throw Error('Release staging must be outside the repository and not contain the repository.')
 if(fs.existsSync(destination))throw Error('Release staging directory already exists; choose a new directory.')
 const assets=[...runtimeAssets(root)].sort()
 if(!assets.includes('src/bootstrap.mjs')||assets.some(name=>/\.(md|markdown)$/i.test(name)||name.startsWith('tests/')||name.startsWith('tools/')))throw Error('Runtime allowlist includes an invalid asset or lacks the native entry point.')
 const migration=JSON.parse(fs.readFileSync(path.join(root,'tools/architecture/migration.json'),'utf8'))
 if(Object.values(migration).some(list=>list.length))throw Error('Release staging is only allowed after all migration exceptions are removed.')
 // Check real path before copying, including symlinked ancestor directories.
 const source=fs.realpathSync(root)
 const manifest=assets.map(name=>{
  const file=path.join(source,name),real=fs.realpathSync(file)
  if(!inside(source,real)||real!==file)throw Error('Unexpected linked runtime asset: '+name)
  return {path:name,sha256:hash(file)}
 })
 fs.mkdirSync(destination)
 for(const item of manifest){
  const to=path.join(destination,item.path)
  fs.mkdirSync(path.dirname(to),{recursive:true})
  fs.copyFileSync(path.join(source,item.path),to,fs.constants.COPYFILE_EXCL)
  if(hash(to)!==item.sha256)throw Error('Staged asset differs: '+item.path)
 }
 return {destination,assetCount:manifest.length,manifest}
}
if(require.main===module){try{console.log(JSON.stringify(stageRelease(process.argv[2]),null,2))}catch(error){console.error(error.message);process.exitCode=1}}
module.exports={stageRelease}
