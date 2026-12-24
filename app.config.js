// app.json holds the real settings. A build made with APP_VARIANT=test is a
// separate app, so it installs beside the Play Store one and leaves that
// app's journal, moods, and settings alone.
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== 'test') return config;
  return {
    ...config,
    name: 'Ambient Test',
    android: { ...config.android, package: 'com.likechess.simplyambient.test' },
  };
};
