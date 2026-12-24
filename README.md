# hasthe.moe
An express.js website for uploading files to https://hasthe.moe. It is mostly to give me a chance to play around with Express and web development.


Features include
 * Uploads restricted via login
 * Browse uploaded files
 * Paste-to-upload on the upload page
 * Way to delete files
 * Account creation (and the ability to turn it off)

 Planned features
 * The next big thing (tm) I haven't realized I want yet
 * Clean code and commenting it, probably.

## Running it
Needs Node.js 22.12 or newer.

 1. `npm ci`
 2. Copy `config/config.json.sample` to `config/config.json` and fill it in. Use a long random string for `cookiesecret`, for example from `openssl rand -hex 32`.
 3. `npm start`, or `npm run devstart` to restart on changes. `PORT` sets the port (default 3000).

The databases are created on first start. To make the first account, set `requireLoginToCreateAccounts` to `false`, sign up, then set it back.

In production, set `NODE_ENV=production` and run it behind an HTTPS nginx proxy that sends `X-Forwarded-Proto`. Session cookies are only sent over HTTPS then.

Config options
 * `secretkey`: lets scripts upload to `/upload/2` and delete files without logging in. Leave it empty to turn that off.
 * `site`: the address used in links to uploaded files
 * `enableuploadform`: turns the upload page on or off
 * `maxuploadmb`: largest allowed upload (default 100)
 * `requireLoginToCreateAccounts`: only lets logged in users create accounts
 * `gacode`: Google Analytics measurement ID, optional

Run the tests with `npm test`.

Features that are up to my interpretation
 * A site that looks okay
