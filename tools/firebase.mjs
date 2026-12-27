// 重做 vendor/firebase.js：從 Firebase 的套件挑出 js/cloud.js 用到的部分，併成一個檔案。
//   npm install --prefix /tmp/fb firebase@13.5.1 esbuild
//   node tools/firebase.mjs /tmp/fb
import { createRequire } from 'node:module';
import path from 'node:path';
const from = path.resolve(process.argv[2] ?? '/tmp/fb'), need = createRequire(path.join(from, 'package.json')), root = path.dirname(import.meta.dirname);
const PICK = {
  'firebase/app': ['initializeApp', 'setLogLevel'],
  'firebase/auth': ['initializeAuth', 'indexedDBLocalPersistence', 'browserLocalPersistence', 'browserPopupRedirectResolver', 'GoogleAuthProvider', 'signInWithPopup', 'getAdditionalUserInfo', 'signOut', 'deleteUser'],
  'firebase/firestore/lite': ['initializeFirestore', 'collection', 'doc', 'query', 'where', 'orderBy', 'limit', 'startAfter', 'getDocs', 'getDoc', 'setDoc', 'deleteDoc', 'writeBatch', 'serverTimestamp', 'Timestamp', 'Bytes'],
};
const { version } = need('firebase/package.json');
await need('esbuild').build({
  stdin: { contents: Object.entries(PICK).map(([m, l]) => `export { ${l.join(', ')} } from '${m}';`).join('\n'), resolveDir: from },
  outfile: process.argv[3] ?? path.join(root, 'vendor/firebase.js'), bundle: true, minify: true, format: 'esm', target: 'es2020', legalComments: 'none',
  banner: { js: `/* Firebase JS SDK ${version}，Copyright Google LLC，Apache License 2.0（見 firebase-LICENSE.txt）。用 tools/firebase.mjs 挑出來的 */` },
});
console.log('Firebase', version);
