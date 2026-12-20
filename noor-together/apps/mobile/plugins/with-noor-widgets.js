/**
 * Expo config plugin: native widget integration for NOOR Together (Phase 9).
 *
 * iOS: adds the App Group to the app, copies widgets/ios/*.swift and widgets/assets into
 *      ios/NoorWidgets/, and adds a WidgetKit app-extension target embedded in the app.
 * Android: the Glance widgets live in the local Expo module modules/noor-widgets (autolinked);
 *      this plugin only copies widget artwork into that module's drawable-nodpi folder.
 *
 * Idempotent: safe to run on every `expo prebuild`. Requires a development build (not Expo Go).
 */
const { withDangerousMod, withEntitlementsPlist, withXcodeProject } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

// Must differ from the NoorWidgets bridge pod's module name, or the app imports the extension module.
const TARGET = 'NoorWidgetExtension';
const GROUP = 'group.app.noor.together';
const DEPLOYMENT_TARGET = '17.0';

const copyDir = (from, to, filter = () => true) => {
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) if (filter(name)) fs.copyFileSync(path.join(from, name), path.join(to, name));
};

function writeIosFiles(projectRoot, platformRoot, bundleId) {
  const src = path.join(projectRoot, 'widgets', 'ios');
  const dest = path.join(platformRoot, TARGET);
  copyDir(src, dest, (n) => n.endsWith('.swift'));
  fs.writeFileSync(path.join(dest, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>$(DEVELOPMENT_LANGUAGE)</string>
  <key>CFBundleDisplayName</key><string>NOOR Together</string>
  <key>CFBundleExecutable</key><string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key><string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key><string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
  <key>CFBundleShortVersionString</key><string>$(MARKETING_VERSION)</string>
  <key>CFBundleVersion</key><string>$(CURRENT_PROJECT_VERSION)</string>
  <key>NSExtension</key>
  <dict><key>NSExtensionPointIdentifier</key><string>com.apple.widgetkit-extension</string></dict>
</dict>
</plist>
`);
  fs.writeFileSync(path.join(dest, `${TARGET}.entitlements`), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>com.apple.security.application-groups</key>
  <array><string>${GROUP}</string></array>
</dict>
</plist>
`);
  // Asset catalog generated from widgets/assets (pet poses and scene backdrops).
  const catalog = path.join(dest, 'Assets.xcassets');
  fs.rmSync(catalog, { recursive: true, force: true });
  fs.mkdirSync(catalog, { recursive: true });
  fs.writeFileSync(path.join(catalog, 'Contents.json'), JSON.stringify({ info: { author: 'xcode', version: 1 } }));
  const art = path.join(projectRoot, 'widgets', 'assets');
  for (const file of fs.readdirSync(art).filter((n) => /\.(png|jpg)$/.test(n))) {
    const set = path.join(catalog, `${file.replace(/\.(png|jpg)$/, '')}.imageset`);
    fs.mkdirSync(set);
    fs.copyFileSync(path.join(art, file), path.join(set, file));
    fs.writeFileSync(path.join(set, 'Contents.json'), JSON.stringify({ images: [{ idiom: 'universal', filename: file, scale: '2x' }], info: { author: 'xcode', version: 1 } }));
  }
  void bundleId;
}

function addExtensionTarget(project, bundleId, appleTeamId) {
  if (project.pbxTargetByName(TARGET)) return project;
  const objects = project.hash.project.objects;
  const swift = fs.readdirSync(path.join(project.filepath, '..', '..', TARGET)).filter((n) => n.endsWith('.swift')).sort();

  // Group + file references.
  const refs = {};
  const mkRef = (name, type) => {
    const uuid = project.generateUuid();
    objects.PBXFileReference[uuid] = { isa: 'PBXFileReference', lastKnownFileType: type, path: `"${name}"`, sourceTree: '"<group>"' };
    objects.PBXFileReference[`${uuid}_comment`] = name;
    refs[name] = uuid;
    return uuid;
  };
  swift.forEach((n) => mkRef(n, 'sourcecode.swift'));
  mkRef('Assets.xcassets', 'folder.assetcatalog');
  mkRef('Info.plist', 'text.plist.xml');
  mkRef(`${TARGET}.entitlements`, 'text.plist.entitlements');
  const groupUuid = project.generateUuid();
  objects.PBXGroup[groupUuid] = { isa: 'PBXGroup', children: Object.entries(refs).map(([n, u]) => ({ value: u, comment: n })), path: TARGET, sourceTree: '"<group>"' };
  objects.PBXGroup[`${groupUuid}_comment`] = TARGET;
  const mainGroup = objects.PBXGroup[project.getFirstProject().firstProject.mainGroup];
  mainGroup.children.push({ value: groupUuid, comment: TARGET });

  // Target (xcode lib also embeds the .appex into the app's Copy Files phase).
  const target = project.addTarget(TARGET, 'app_extension', TARGET, `${bundleId}.widgets`);
  const buildFile = (name) => {
    const uuid = project.generateUuid();
    objects.PBXBuildFile[uuid] = { isa: 'PBXBuildFile', fileRef: refs[name], fileRef_comment: name };
    objects.PBXBuildFile[`${uuid}_comment`] = `${name} in ${name.endsWith('.swift') ? 'Sources' : 'Resources'}`;
    return { value: uuid, comment: objects.PBXBuildFile[`${uuid}_comment`] };
  };
  const phase = (isa, name, files) => {
    const uuid = project.generateUuid();
    objects[isa] ??= {};
    objects[isa][uuid] = { isa, buildActionMask: 2147483647, files, runOnlyForDeploymentPostprocessing: 0 };
    objects[isa][`${uuid}_comment`] = name;
    target.pbxNativeTarget.buildPhases.push({ value: uuid, comment: name });
  };
  phase('PBXSourcesBuildPhase', 'Sources', swift.map(buildFile));
  phase('PBXFrameworksBuildPhase', 'Frameworks', []);
  phase('PBXResourcesBuildPhase', 'Resources', [buildFile('Assets.xcassets')]);

  // Make the embed phase look like Xcode's own and depend on the extension.
  for (const [key, value] of Object.entries(objects.PBXCopyFilesBuildPhase ?? {})) {
    if (typeof value === 'object' && value.name === '"Copy Files"' && value.dstSubfolderSpec === 13) {
      value.name = '"Embed Foundation Extensions"';
      objects.PBXCopyFilesBuildPhase[`${key}_comment`] = 'Embed Foundation Extensions';
    }
  }
  project.addTargetDependency(project.getFirstTarget().uuid, [target.uuid]);

  // Build settings.
  const appConfigs = project.pbxXCBuildConfigurationSection();
  const team = appleTeamId ?? Object.values(appConfigs).find((c) => c?.buildSettings?.DEVELOPMENT_TEAM)?.buildSettings.DEVELOPMENT_TEAM;
  const list = objects.XCConfigurationList[target.pbxNativeTarget.buildConfigurationList];
  for (const { value } of list.buildConfigurations) {
    const config = appConfigs[value];
    config.buildSettings = {
      ...config.buildSettings,
      ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME: 'AccentColor',
      CLANG_ENABLE_MODULES: 'YES',
      CODE_SIGN_ENTITLEMENTS: `${TARGET}/${TARGET}.entitlements`,
      CODE_SIGN_STYLE: 'Automatic',
      CURRENT_PROJECT_VERSION: 1,
      ...(team ? { DEVELOPMENT_TEAM: team } : {}),
      GENERATE_INFOPLIST_FILE: 'NO',
      INFOPLIST_FILE: `${TARGET}/Info.plist`,
      IPHONEOS_DEPLOYMENT_TARGET: DEPLOYMENT_TARGET,
      LD_RUNPATH_SEARCH_PATHS: '"$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"',
      MARKETING_VERSION: '0.1.0',
      PRODUCT_BUNDLE_IDENTIFIER: `${bundleId}.widgets`,
      PRODUCT_NAME: '"$(TARGET_NAME)"',
      SKIP_INSTALL: 'YES',
      SWIFT_EMIT_LOC_STRINGS: 'YES',
      SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: '"1,2"',
    };
  }
  return project;
}

const withNoorWidgets = (config) => {
  const bundleId = config.ios?.bundleIdentifier ?? 'app.noor.together';
  config = withEntitlementsPlist(config, (c) => {
    const groups = new Set(c.modResults['com.apple.security.application-groups'] ?? []);
    groups.add(GROUP);
    c.modResults['com.apple.security.application-groups'] = [...groups];
    return c;
  });
  config = withDangerousMod(config, ['ios', (c) => { writeIosFiles(c.modRequest.projectRoot, c.modRequest.platformProjectRoot, bundleId); return c; }]);
  config = withXcodeProject(config, (c) => { addExtensionTarget(c.modResults, bundleId, config.ios?.appleTeamId); return c; });
  config = withDangerousMod(config, ['android', (c) => {
    const art = path.join(c.modRequest.projectRoot, 'widgets', 'assets');
    const res = path.join(c.modRequest.projectRoot, 'modules', 'noor-widgets', 'android', 'src', 'main', 'res', 'drawable-nodpi');
    fs.mkdirSync(res, { recursive: true });
    for (const file of fs.readdirSync(art).filter((n) => /\.(png|jpg)$/.test(n))) fs.copyFileSync(path.join(art, file), path.join(res, file.replaceAll('-', '_')));
    return c;
  }]);
  return config;
};

module.exports = withNoorWidgets;
module.exports.addExtensionTarget = addExtensionTarget;
module.exports.writeIosFiles = writeIosFiles;
