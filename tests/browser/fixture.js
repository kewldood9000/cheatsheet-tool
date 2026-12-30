// Development-only helper served exclusively by loadApp's separate fixture page.
// The candidate never swaps active state. Legacy reference releases are unmodified
// and use their historical mutable doc only to prepare identical fixtures.
const ownedFixtureRuntime=typeof currentProject==='function'
if(ownedFixtureRuntime)Object.defineProperty(window,'doc',{get:()=>currentProject(),configurable:false})
function installFixture(project){
 if(ownedFixtureRuntime){const {token}=projectSession.begin('fixture');try{projectSession.commit(token,project)}catch(error){projectSession.cancel(token);throw error}}
 else doc=project
 return doc
}
function editFixture(operation){
 const draft=copy(doc);operation(draft);return installFixture(draft)
}
function fixtureQueries(project){
 if(typeof projectQueries==='function')return projectQueries(project)
 // Historical baseline implementations use implicit state in their geometry.
 // Only their test fixture page needs this compatibility path.
 doc=project;return {boxes,objects,find,parent,style,locked,safe,layoutOf,siblings}
}
