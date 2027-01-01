'use strict';

const { createServer } = require('node:http');
const { isAbsolute } = require('node:path');
const handleEngineeringRequest = require('./handlers.cjs');

const origin = process.env.ENGINEERING_PUBLIC_ORIGIN;
const feedbackDir = process.env.ENGINEERING_FEEDBACK_DIR;
const port = Number(process.env.ENGINEERING_PORT || '4325');
const site = new URL(origin || 'about:blank');
if (site.protocol !== 'https:' || site.origin !== origin || !feedbackDir || !isAbsolute(feedbackDir)) {
  throw new Error('Set ENGINEERING_PUBLIC_ORIGIN to an HTTPS origin and ENGINEERING_FEEDBACK_DIR to a private absolute path.');
}
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid ENGINEERING_PORT.');

process.umask(0o077);
const server = createServer({ requestTimeout: 190_000 }, (req, res) => {
  handleEngineeringRequest(req, res, () => {
    res.writeHead(404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end('{"error":"not-found"}');
  });
});
server.listen(port, '127.0.0.1', () => console.log(`Engineering API listening on 127.0.0.1:${port}`));
