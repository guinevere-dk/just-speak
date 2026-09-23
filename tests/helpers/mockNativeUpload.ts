/** Test-only native upload stand-in; sends actual multipart bytes to the local HTTP gateway. */
export async function uploadAsync(url: string, _uri: string, options: any) {
  const form = new FormData();
  for (const [key,value] of Object.entries(options.parameters)) form.append(key,String(value));
  form.append('file',new Blob([new Uint8Array([0,1,2,3,4,5,6,7])],{type:options.mimeType}), 'test.m4a');
  const response=await fetch(url,{method:'POST',headers:options.headers,body:form});
  return {status:response.status,body:await response.text()};
}
export function createUploadTask(url: string, uri: string, options: any) {
  return { uploadAsync: () => uploadAsync(url,uri,options), cancelAsync: async () => {} };
}
