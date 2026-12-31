const { appendFile, readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

// Room derives the implementation name from WorkDatabase and calls its
// constructor by reflection during WorkManager startup, before JS can run.
const rules = `# PipWise: keep WorkManager's Room database entry point for R8
-keep class androidx.work.impl.WorkDatabase
-keep class androidx.work.impl.WorkDatabase_Impl { public <init>(); }
# WorkerWrapper loads input mergers by name for one-time AdMob jobs.
-keep class androidx.work.OverwritingInputMerger { public <init>(); }
-keep class androidx.work.ArrayCreatingInputMerger { public <init>(); }`;

module.exports = function withWorkDatabaseRules(config) {
  return withDangerousMod(config, ['android', async mod => {
    const path = join(mod.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
    const existing = await readFile(path, 'utf8');
    if (!existing.replace(/\r\n/g, '\n').includes(rules)) {
      await appendFile(path, `\n${rules}\n`);
    }
    return mod;
  }]);
};
