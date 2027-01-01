'use strict';

const { randomUUID } = require('node:crypto');
const { appendFile, mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const acceptsSiteRequest = require('./request-origin.cjs');

const directory = process.env.ENGINEERING_FEEDBACK_DIR || join(__dirname, 'data');
const maxBytes = 32 * 1024;
const consentVersion = '2026-12-11-draft';
let pendingWrite = Promise.resolve();

module.exports = function handleFeedback(req, res) {
  function respond(status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return respond(405, { error: 'method' });
  }

  if (!acceptsSiteRequest(req)) {
    return respond(403, { error: 'origin' });
  }
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    return respond(415, { error: 'type' });
  }
  if (Number(req.headers['content-length']) > maxBytes) {
    return respond(413, { error: 'size' });
  }

  const chunks = [];
  let size = 0;
  let oversized = false;
  req.on('data', chunk => {
    if (oversized) return;
    size += chunk.length;
    if (size > maxBytes) {
      oversized = true;
      chunks.length = 0;
      respond(413, { error: 'size' });
      return;
    }
    chunks.push(chunk);
  });
  req.on('error', () => {
    if (!res.writableEnded && !res.destroyed) respond(400, { error: 'invalid' });
  });
  req.on('end', async () => {
    if (oversized || res.writableEnded || res.destroyed) return;
    let fields;
    try {
      fields = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return respond(400, { error: 'invalid' });
    }

    const read = key => typeof fields?.[key] === 'string' ? fields[key].trim() : '';
    const subject = read('subject');
    const email = read('email');
    const message = read('message');
    if (read('consent') !== consentVersion) return respond(400, { error: 'consent' });
    if (!subject || subject.length > 120 || !message || message.length > 4000
        || email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return respond(400, { error: 'invalid' });
    }

    const id = randomUUID();
    const record = JSON.stringify({ id, receivedAt: new Date().toISOString(), consentVersion, subject, email, message }) + '\n';
    const write = pendingWrite.then(async () => {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await appendFile(join(directory, 'feedback.jsonl'), record, { encoding: 'utf8', mode: 0o600, flush: true });
    });
    pendingWrite = write.catch(() => {});
    try {
      await write;
      respond(201, { id });
    } catch {
      respond(500, { error: 'storage' });
    }
  });
};
