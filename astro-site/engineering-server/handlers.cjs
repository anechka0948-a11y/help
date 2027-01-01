'use strict';



const handleFeedback = require('./feedback.cjs');
const acceptsSiteRequest = require('./request-origin.cjs');
const {join, delimiter} = require('node:path');
const {execFile} = require('node:child_process');
let readingDocument = false;

function extractText(req,res,config) {
  const respond = (status,payload) => res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(payload));
  if (!acceptsSiteRequest(req)) {
    respond(403,{error:'origin'});
    return;
  }
  if (!config.types.includes(req.headers['content-type'])) {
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
  const env = process.platform === 'win32'
    ? {...process.env,PYTHONPATH:[join(__dirname,'.python-packages'),process.env.PYTHONPATH].filter(Boolean).join(delimiter)}
    : process.env;
  const worker = execFile(config.command,config.args,{timeout:config.timeout || 90_000,maxBuffer:40_000_000,windowsHide:true,encoding:'utf8',env},(error,stdout) => {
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

module.exports = function handleEngineeringRequest(req,res,next) {
  const path = req.url.split('?')[0];
  const python = process.env.STROY_PDF_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
  if (path === '/api/feedback') return handleFeedback(req,res);
  if (path === '/api/project-pages' && req.method === 'POST') {
    extractText(req,res,{types:['application/pdf'],limit:50,command:python,args:[join(__dirname,'pdf-text.py')]});
    return;
  }
  if (path === '/api/image-text' && req.method === 'POST') {
    const ocr = process.platform === 'win32'
      ? {command:'powershell.exe',args:['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',join(__dirname,'image-text.ps1')]}
      : {command:python,args:[join(__dirname,'image_ocr.py')]};
    extractText(req,res,{types:['image/png','image/jpeg'],limit:15,...ocr});
    return;
  }
  if ((path === '/api/table-pdf' || path === '/api/table-docx') && req.method === 'POST') {
    const pdf = path === '/api/table-pdf';
    extractText(req,res,{types:[pdf?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],limit:20,
      command:python,args:[join(__dirname,'table-document.py'),pdf?'pdf':'docx'],timeout:180_000});
    return;
  }
  if (path === '/api/table-excel' && req.method === 'POST') {
    extractText(req,res,{types:['application/json'],limit:10,command:process.execPath,args:[join(__dirname,'table-export.mjs')],binary:true});
    return;
  }
  next();
};
