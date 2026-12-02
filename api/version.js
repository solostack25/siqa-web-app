// Which build of the web app is live. The web app polls this and reloads itself
// when it changes, so testers never have to close and reopen the home-screen app.
module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.json({ v: process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || 'dev' });
};
