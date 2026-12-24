// Android's packager compresses file types it does not know, and the audio
// player cannot open a compressed resource. FLAC is not on its default list,
// so ask for it to be stored as it is, like MP3 and WAV already are.
const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = function withStoredFlac(config) {
  return withAppBuildGradle(config, mod => {
    if (mod.modResults.contents.includes("noCompress 'flac'")) return mod;
    const next = mod.modResults.contents.replace(
      /androidResources\s*\{/,
      match => `${match}\n        noCompress 'flac'`,
    );
    if (next === mod.modResults.contents) {
      throw new Error('withStoredFlac: no androidResources block in app/build.gradle');
    }
    mod.modResults.contents = next;
    return mod;
  });
};
