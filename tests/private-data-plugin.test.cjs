const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { AndroidConfig } = require('expo/config-plugins');

test('generated Android builds opt out of cloud backups and exclude private data from device transfer', async () => {
  const config = require('../app.json').expo;
  assert.equal(config.android.allowBackup, false);
  assert.ok(config.android.blockedPermissions.includes('com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE'));
  assert.ok(config.plugins.includes('./plugins/withPrivateDataRules.cjs'));
  assert.equal(config.plugins.find(p => p[0] === 'expo-secure-store')[1].configureAndroidBackup, false);
  for (const permission of ['READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'SYSTEM_ALERT_WINDOW', 'USE_BIOMETRIC', 'USE_FINGERPRINT']) {
    assert.ok(config.android.blockedPermissions.includes('android.permission.' + permission));
  }
  const mod = { exports: {} };
  let manifestMod, resourceMod, fileName, xml;
  vm.runInNewContext(fs.readFileSync('plugins/withPrivateDataRules.cjs', 'utf8'), {
    module: mod, require(name) {
      if (name === 'node:path') return require('node:path').posix;
      if (name === 'node:fs/promises') return {
        mkdir: async () => {},
        writeFile: async (file, content) => { fileName = file; xml = content; },
      };
      assert.equal(name, 'expo/config-plugins');
      return { AndroidConfig,
        withAndroidManifest(c, fn) { manifestMod = fn; return c; },
        withDangerousMod(c, [platform, fn]) { assert.equal(platform, 'android'); resourceMod = fn; return c; },
      };
    },
  });
  mod.exports(config);
  const application = { $: { 'android:name': '.MainApplication' } };
  const manifest = { manifest: { application: [application] } };
  manifestMod({ modResults: manifest });
  assert.equal(application.$['android:usesCleartextTraffic'], 'false');
  assert.equal(application.$['android:fullBackupContent'], 'false');
  assert.equal(application.$['android:dataExtractionRules'], '@xml/pipwise_private_data');
  await resourceMod({ modRequest: { platformProjectRoot: '/android' } });
  assert.equal(fileName, '/android/app/src/main/res/xml/pipwise_private_data.xml');
  for (const mode of ['cloud-backup', 'device-transfer']) {
    const rules = xml.split('<' + mode + '>')[1].split('</' + mode + '>')[0];
    assert.doesNotMatch(rules, /<include/);
    for (const domain of ['sharedpref','database','root','external','file','device_sharedpref','device_root','device_database','device_file']) {
      assert.ok(rules.includes('<exclude domain="' + domain + '" path="."/>'));
    }
  }
});
