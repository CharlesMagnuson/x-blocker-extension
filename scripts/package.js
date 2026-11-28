#!/usr/bin/env node
// Zip the files the browser actually loads into dist/:
//   dist/x-blocker-<version>.zip          Chrome Web Store
//   dist/x-blocker-<version>-firefox.zip  addons.mozilla.org
// The file list is derived from manifest.json so it cannot drift from what
// the extension references. Tests, docs, node_modules and Chrome's generated
// _metadata folder are never included.
//
// The Firefox build is the same code with two generated files:
//   - manifest.json gains browser_specific_settings.gecko (AMO requires an
//     add-on id and a data_collection_permissions declaration for Manifest V3;
//     "world": "MAIN" and match_origin_as_fallback need Firefox 128, the
//     data-collection key needs 140).
//   - rules.json drops the resource types Firefox does not know. Firefox
//     silently discards an invalid static rule once an extension is installed,
//     so an unknown enum value would disable the whole rule.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');

// The id of the existing X Blocker listing on addons.mozilla.org. AMO rejects
// any upload whose manifest id differs from the listing's, so never change it.
const GECKO_ID = '{0821bcf3-8be6-4379-a99e-5d47ee994f4d}';
const FIREFOX_MIN_VERSION = '140.0';
const FIREFOX_UNSUPPORTED_RESOURCE_TYPES = new Set(['webtransport', 'webbundle']);

function shippingFiles(manifest) {
  const files = new Set(['manifest.json']);
  for (const file of Object.values(manifest.icons || {})) files.add(file);
  for (const file of Object.values(manifest.action?.default_icon || {})) files.add(file);
  for (const cs of manifest.content_scripts || []) {
    for (const file of cs.js || []) files.add(file);
    for (const file of cs.css || []) files.add(file);
  }
  for (const rs of manifest.declarative_net_request?.rule_resources || []) files.add(rs.path);
  if (manifest.background?.service_worker) files.add(manifest.background.service_worker);
  return [...files];
}

function firefoxManifest(manifest) {
  return {
    ...manifest,
    browser_specific_settings: {
      gecko: {
        id: GECKO_ID,
        strict_min_version: FIREFOX_MIN_VERSION,
        data_collection_permissions: { required: ['none'] },
      },
    },
  };
}

function firefoxRules(rules) {
  return rules.map((rule) => {
    const types = rule.condition?.resourceTypes;
    if (!types) return rule;
    return {
      ...rule,
      condition: {
        ...rule.condition,
        resourceTypes: types.filter((t) => !FIREFOX_UNSUPPORTED_RESOURCE_TYPES.has(t)),
      },
    };
  });
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
}

function zip(out, cwd, files) {
  fs.rmSync(out, { force: true });
  // -X drops macOS extended attributes and resource forks from the archive.
  execFileSync('zip', ['-X', '-q', out, ...files], { cwd, stdio: 'inherit' });
  console.log(`wrote ${path.relative(ROOT, out)} (${files.length} files)`);
}

function main() {
  const manifest = readJson('manifest.json');
  const files = shippingFiles(manifest);
  for (const file of files) {
    if (!fs.existsSync(path.join(ROOT, file))) {
      console.error(`manifest references missing file: ${file}`);
      process.exit(1);
    }
  }
  const dist = path.join(ROOT, 'dist');
  fs.mkdirSync(dist, { recursive: true });

  // Chrome: zip the repo files as they are.
  zip(path.join(dist, `x-blocker-${manifest.version}.zip`), ROOT, files);

  // Firefox: stage a copy with the generated manifest and rules.
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'x-blocker-firefox-'));
  try {
    for (const file of files) {
      fs.mkdirSync(path.dirname(path.join(stage, file)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, file), path.join(stage, file));
    }
    fs.writeFileSync(path.join(stage, 'manifest.json'), JSON.stringify(firefoxManifest(manifest), null, 2) + '\n');
    for (const rs of manifest.declarative_net_request?.rule_resources || []) {
      fs.writeFileSync(path.join(stage, rs.path), JSON.stringify(firefoxRules(readJson(rs.path)), null, 2) + '\n');
    }
    zip(path.join(dist, `x-blocker-${manifest.version}-firefox.zip`), stage, files);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

if (require.main === module) main();
module.exports = { shippingFiles, firefoxManifest, firefoxRules, GECKO_ID, FIREFOX_MIN_VERSION, FIREFOX_UNSUPPORTED_RESOURCE_TYPES };
