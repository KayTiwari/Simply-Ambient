const {
  getSentryExpoConfig
} = require("@sentry/react-native/metro");

const config = getSentryExpoConfig(__dirname);

// phosphor-react-native uses the modern "exports" field in its package.json,
// which Metro's resolver only honors when this flag is on.
config.resolver.unstable_enablePackageExports = true;

// The generated soundscapes are lossless loops on phones.
config.resolver.assetExts = [...config.resolver.assetExts, "flac"];

// Local development only. The web build calls same-origin /api/horoscope and
// /api/tarot, which exist in production as Vercel functions (see api/). The
// Expo dev server has no such routes and answers them with the app's HTML,
// so Stars showed its "could not arrive" states on localhost. Serve the same
// handler files from the dev server so local web behaves like the deployed
// site. Nothing here is part of an exported build.
const path = require("path");
const { pathToFileURL } = require("url");

const DEV_API_ROUTES = {
  "/api/horoscope": "horoscope.js",
  "/api/tarot": "tarot.js",
};
const upstreamEnhance = config.server && config.server.enhanceMiddleware;

config.server = {
  ...config.server,
  enhanceMiddleware: (middleware, server) => {
    const inner = upstreamEnhance ? upstreamEnhance(middleware, server) : middleware;
    return (req, res, next) => {
      let url;
      try {
        url = new URL(req.url, "http://localhost");
      } catch {
        return inner(req, res, next);
      }
      const file = DEV_API_ROUTES[url.pathname];
      if (!file) return inner(req, res, next);

      const sendJson = (status, body) => {
        res.statusCode = status;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify(body));
      };
      // The small slice of the Vercel request and response the handlers use.
      const vercelReq = { query: Object.fromEntries(url.searchParams) };
      const vercelRes = {
        setHeader: (name, value) => res.setHeader(name, value),
        status: code => ({ json: body => sendJson(code, body) }),
      };
      import(pathToFileURL(path.join(__dirname, "api", file)).href)
        .then(mod => mod.default(vercelReq, vercelRes))
        .catch(() => sendJson(502, { error: "dev_api_proxy_failed" }));
    };
  },
};

module.exports = config;