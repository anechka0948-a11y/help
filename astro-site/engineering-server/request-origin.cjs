'use strict';

module.exports = function acceptsSiteRequest(req) {
  const host = req.headers.host || '';
  const origin = req.headers.origin;
  const site = process.env.ENGINEERING_PUBLIC_ORIGIN;
  if (site) return host === new URL(site).host && (!origin || origin === site);
  return /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) && (!origin || origin === 'http://' + host);
};
