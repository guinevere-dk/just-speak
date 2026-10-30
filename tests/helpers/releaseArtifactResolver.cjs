// Route existing integration fixtures to the actual emitted server modules.
const fs=require('fs'),path=require('path');
module.exports=(request,options)=>{
 const resolved=options.defaultResolver(request,options);
 const root=path.resolve(__dirname,'../..'),rel=path.relative(root,resolved).replace(/\\/g,'/');
 if(rel.startsWith('src/')){
  const target=path.join(process.env.RELEASE_ARTIFACT_ROOT,'app',rel.replace(/\.tsx?$/,'.js'));
  if(fs.existsSync(target)){
   fs.appendFileSync(process.env.RELEASE_ARTIFACT_TRACE,rel+'\n');
   return target;
  }
  if(rel.startsWith('src/server/'))throw Error('SERVER_MODULE_MISSING_FROM_ARTIFACT: '+rel);
 }
 return resolved;
};
