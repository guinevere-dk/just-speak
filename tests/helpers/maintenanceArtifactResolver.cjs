'use strict';
const fs=require('fs'),path=require('path');
const resolveRelease=require('./releaseArtifactResolver.cjs');
// The shared resolver records source->artifact redirects. Also record imports
// between emitted JS modules, which already resolve inside the artifact and
// otherwise leave no redirect trace (e.g. routes -> maintenanceWork).
module.exports=(request,options)=>{
 const resolved=resolveRelease(request,options);
 const app=path.join(process.env.RELEASE_ARTIFACT_ROOT,'app');
 const relative=path.relative(app,resolved).replace(/\\/g,'/');
 if(relative.startsWith('src/server/')&&relative.endsWith('.js'))
  fs.appendFileSync(process.env.RELEASE_ARTIFACT_TRACE,relative.replace(/\.js$/,'.ts')+'\n');
 return resolved;
};
