const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

// Some Android 12+ manufacturers still permit device transfer with allowBackup=false.
// Exclude all app storage, including SecureStore preferences and AsyncStorage databases.
const exclusions = [
  'root', 'file', 'database', 'sharedpref', 'external',
  'device_root', 'device_file', 'device_database', 'device_sharedpref',
].map(domain => `    <exclude domain="${domain}" path="."/>`).join('\n');
const extractionRules = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
${exclusions}
  </cloud-backup>
  <device-transfer>
${exclusions}
  </device-transfer>
</data-extraction-rules>
`;

module.exports = function withPrivateDataRules(config) {
  withAndroidManifest(config, mod => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    application.$['android:fullBackupContent'] = 'false';
    application.$['android:dataExtractionRules'] = '@xml/pipwise_private_data';
    application.$['android:usesCleartextTraffic'] = 'false';
    return mod;
  });
  return withDangerousMod(config, ['android', async mod => {
    const xml = join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    await mkdir(xml, { recursive: true });
    await writeFile(join(xml, 'pipwise_private_data.xml'), extractionRules);
    return mod;
  }]);
};
