const fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const prefix='/cheatsheet-tool/'
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8'}

// A clean runtime asset allowlist, shared with historical baseline tests.
// Never serve test fixtures, Markdown, private notes or arbitrary paths.
function runtimeAssets(root){
 root=path.resolve(root)
 const assets=new Set()
 function add(name){
   const full=path.join(root,name)
   if(fs.statSync(full).isFile()&&!fs.lstatSync(full).isSymbolicLink())assets.add(name)
   else throw Error('Invalid runtime asset: '+name)
 }
 const candidate=fs.existsSync(path.join(root,'tools/architecture/runtime-assets.json'))
 if(candidate){
   const read=name=>JSON.parse(fs.readFileSync(path.join(root,name),'utf8'))
   for(const name of read('tools/architecture/runtime-assets.json'))add(name)
   const policy=read('tools/architecture/policy.json'),migration=read('tools/architecture/migration.json')
   for(const e of migration.legacyRuntimeScripts)add(e.path)
   const walk=dir=>{
     for(const e of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){
       const name=dir+'/'+e.name
       if(e.isSymbolicLink())throw Error('Unexpected symlink '+name)
       if(e.isDirectory())walk(name)
       else if(/\.(?:mjs|js)$/.test(name))add(name)
     }
   }
   walk('src')
   for(const name of policy.vendorScripts)if(!assets.has(name))throw Error('Missing vendor asset: '+name)
 }else{
   // Original release has no manifest. Enumerate only its existing runtime
   // entry, root classic scripts/styles, and known static asset directories.
   for(const e of fs.readdirSync(root,{withFileTypes:true}))
     if(e.isFile()&&/\.(?:html|js|css|svg|json)$/.test(e.name))add(e.name)
   for(const dir of ['math','examples'])
     for(const e of fs.readdirSync(path.join(root,dir),{withFileTypes:true}))
       if(e.isFile()&&mime[path.extname(e.name)])add(dir+'/'+e.name)
 }
 return assets
}
async function serveApp(root=process.cwd(),{fixture=false,assetManifest}={}){
 root=path.resolve(root)
 const assets=assetManifest?new Set(assetManifest):runtimeAssets(root)
 const server=http.createServer((req,res)=>{
   try{
     const url=new URL(req.url,'http://127.0.0.1')
     if(!url.pathname.startsWith(prefix)||!['GET','HEAD'].includes(req.method)){res.writeHead(404).end();return}
     const name=decodeURIComponent(url.pathname.slice(prefix.length))||'index.html'
     // Separate development-only page. The shipping entry remains byte-for-byte
     // unchanged, and the fixture helpers are not in the runtime allowlist.
     if(fixture&&['__fixture.html','__fixture.js','__fixture-native.mjs'].includes(name)){
       const html=name==='__fixture.html',native=fs.existsSync(path.join(root,'src/presentation/workspace/compose.mjs')),module=name==='__fixture-native.mjs'
       const page=html?fs.readFileSync(path.join(root,'index.html'),'utf8'):null
       const body=html?(native?page.replace('./src/bootstrap.mjs','__fixture-native.mjs'):page+'\n<script src="__fixture.js"></script>'):fs.readFileSync(path.join(__dirname,module?'fixture-native.mjs':'fixture.js'),'utf8')
       res.writeHead(200,{'Content-Type':mime[html?'.html':module?'.mjs':'.js'],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
       res.end(req.method==='HEAD'?undefined:body);return
     }
     if(!assets.has(name)){res.writeHead(404).end();return}
     const type=mime[path.extname(name)]
     if(!type){res.writeHead(415).end();return}
     res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
     if(req.method==='HEAD'){res.end();return}
     fs.createReadStream(path.join(root,name)).on('error',()=>res.destroy()).pipe(res)
   }catch{res.writeHead(400).end()}
 })
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
 server.unref()
 const origin='http://127.0.0.1:'+server.address().port
 return {origin,url:origin+prefix+(fixture?'__fixture.html':'index.html'),assets,close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})}
}
const hosts=new WeakMap()
async function loadApp(page,root=process.cwd()){
 const prior=hosts.get(page)
 if(prior&&prior.root===path.resolve(root)){await page.goto(prior.host.url);return prior.host}
 if(prior)await prior.host.close()
 const host=await serveApp(root,{fixture:true})
 hosts.set(page,{root:path.resolve(root),host})
 page.once('close',()=>{void host.close()})
 try{
   await page.goto(host.url)
   return host
 }catch(e){await host.close();throw e}
}
module.exports={serveApp,loadApp,runtimeAssets}
