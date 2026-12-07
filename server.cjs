'use strict';

const http = require('node:http');
const {readFile} = require('node:fs/promises');
const {join} = require('node:path');
const {execFile} = require('node:child_process');
const files = {
  '/': ['index.html','text/html'],
  '/style.css': ['style.css','text/css'],
  '/app.js': ['app.js','text/javascript'],
  '/tools.js': ['tools.js','text/javascript'],
  '/networks.js': ['networks.js','text/javascript'],
  '/construction-chat.js': ['construction-chat.js','text/javascript'],
  '/engineering-site.webp': ['engineering-site.webp','image/webp'],
  '/geometry-background.webp': ['geometry-background.webp','image/webp'],
  '/engineering-blueprint.webp': ['engineering-blueprint.webp','image/webp'],
  '/excavation-blueprint.webp': ['excavation-blueprint.webp','image/webp']
};
const port = Number(process.env.STROY_PORT || 4173);
let readingDocument = false;

function extractText(req,res,config) {
  const respond = (status,payload) => res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(payload));
  if (!config.types.includes(req.headers['content-type']) || (req.headers.origin && req.headers.origin !== 'http://127.0.0.1:'+port && req.headers.origin !== 'http://localhost:'+port)) {
    respond(415,{error:'invalid'});
    return;
  }
  if (readingDocument) {
    respond(429,{error:'busy'});
    return;
  }
  const bytes = config.limit * 1024 * 1024;
  if (Number(req.headers['content-length']) > bytes) {
    respond(413,{error:'size'});
    return;
  }
  readingDocument = true;
  const worker = execFile(config.command,config.args,{timeout:config.timeout || 90_000,maxBuffer:40_000_000,windowsHide:true,encoding:'utf8'},(error,stdout) => {
    readingDocument = false;
    if (res.writableEnded || res.destroyed) return;
    try {
      if (error) throw error;
      if (config.binary) {
        const workbook = stdout.match(/^WORKBOOK:([A-Za-z0-9+/=]+)\r?$/m);
        if (!workbook) throw Error('Missing workbook');
        const bytes = Buffer.from(workbook[1],'base64');
        if (bytes.readUInt32LE(0) !== 0x04034b50) throw Error('Invalid workbook');
        res.writeHead(200,{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Cache-Control':'no-store'}).end(bytes);
        return;
      }
      const payload = JSON.parse(stdout);
      respond(payload.error ? 422 : 200,payload);
    } catch {
      respond(500,{error:'reader'});
    }
  });
  let received = 0;
  req.on('data',chunk => {
    received += chunk.length;
    if (received > bytes) {
      if (!res.writableEnded) respond(413,{error:'size'});
      worker.kill();
      return;
    }
    if (!worker.stdin.write(chunk)) {
      req.pause();
      worker.stdin.once('drain',() => req.resume());
    }
  });
  worker.stdin.on('error',() => req.resume());
  worker.stdin.on('close',() => req.resume());
  req.on('end',() => worker.stdin.end());
  res.on('close',() => { if (!res.writableEnded) worker.kill(); });
}

http.createServer(async (req,res) => {
  const path = req.url.split('?')[0];
  if (path === '/api/project-pages' && req.method === 'POST') {
    extractText(req,res,{types:['application/pdf'],limit:50,command:process.env.STROY_PDF_PYTHON || 'python',args:[join(__dirname,'pdf-text.py')]});
    return;
  }
  if (path === '/api/image-text' && req.method === 'POST') {
    extractText(req,res,{types:['image/png','image/jpeg'],limit:15,command:'powershell.exe',args:['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',join(__dirname,'image-text.ps1')]});
    return;
  }
  if ((path === '/api/table-pdf' || path === '/api/table-docx') && req.method === 'POST') {
    const pdf = path === '/api/table-pdf';
    extractText(req,res,{types:[pdf?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],limit:20,
      command:process.env.STROY_PDF_PYTHON || 'python',args:[join(__dirname,'table-document.py'),pdf?'pdf':'docx'],timeout:180_000});
    return;
  }
  if (path === '/api/table-excel' && req.method === 'POST') {
    extractText(req,res,{types:['application/json'],limit:10,command:process.execPath,args:[join(__dirname,'table-export.mjs')],binary:true});
    return;
  }
  const file = Object.hasOwn(files,path) && files[path];
  if (!file || !['GET','HEAD'].includes(req.method)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const [name,type] = file;
    const body = await readFile(join(__dirname,'dist',name));
    const contentType = type.startsWith('image/') ? type : type+'; charset=utf-8';
    res.writeHead(200,{'Content-Type':contentType,'Content-Length':body.length,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(500).end();
  }
}).listen(port,'127.0.0.1',() => console.log('http://127.0.0.1:' + port));
