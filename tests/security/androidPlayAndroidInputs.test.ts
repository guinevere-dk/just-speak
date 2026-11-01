const {publicPath,validatePublicPaths}=require('../../scripts/androidPlayIsolatedStage.cjs');
const cmake=['node_modules/expo-sqlite/android/CMakeLists.txt',
 'node_modules/react-native-safe-area-context/android/src/main/jni/CMakeLists.txt',
 'node_modules/expo-modules-core/android/CMakeLists.txt',
 'node_modules/react-native/ReactAndroid/cmake-utils/default-app-setup/CMakeLists.txt'];
const font='node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Feather.ttf';
const image='node_modules/react-native/Libraries/LogBox/UI/LogBoxImages/close.png';
const entry=(path:string)=>({path,kind:'dependency'});
test('four referenced CMake entry files and exact precompiled header accepted',()=>{
 for(const name of [...cmake,'node_modules/expo-modules-core/android/src/main/cpp/ExpoHeader.pch'])expect(()=>publicPath(entry(name))).not.toThrow();
});
test('app Feather font and five literal LogBox image imports accepted',()=>{
 expect(()=>publicPath(entry(font))).not.toThrow();
 for(const name of ['alert-triangle.png','chevron-left.png','chevron-right.png','close.png','loader.png'])expect(()=>publicPath(entry(image.replace('close.png',name)))).not.toThrow();
});
test.each(['node_modules/other/android/CMakeLists.txt','node_modules/expo-sqlite/ios/CMakeLists.txt',
 'node_modules/expo-sqlite/android/cmakelists.txt','node_modules/expo-sqlite/android/CMakeLists.txt.exe',
 'node_modules/expo-modules-core/android/src/main/cpp/Other.pch'])('CMake/header alias rejected: %s',name=>expect(()=>publicPath(entry(name))).toThrow());
test.each([font.replace('Feather.ttf','Ionicons.ttf'),font.replace('Feather.ttf','Feather.otf'),font.replace('@expo/vector-icons','other'),
 image.replace('close.png','other.png'),image.replace('close.png','close.jpg'),image.replace('react-native','other'),
 'node_modules/expo/node_modules/@expo/log-box/assets/loader.png','node_modules/metro/src/integration_tests/basic_bundle/test.png'])
 ('unreferenced font/image rejected: %s',name=>expect(()=>publicPath(entry(name))).toThrow());
test.each(['../'+font,'C:/'+font,cmake[0].replace('/android/','/.env/'),cmake[0]+'/../private.txt',
 'node_modules/other/con.png','node_modules/other/upload.dll'])('unsafe path still rejects: %s',name=>expect(()=>publicPath(entry(name))).toThrow());
test('new permissions do not bypass case-fold and file/directory prefix collision',()=>{
 // Both headers satisfy the old source/header predicate; shared collision engine rejects aliases.
 for(const paths of [['src/native.ts','src/NATIVE.ts'],['src/native.ts','src/native.ts/child.ts']])
  expect(()=>validatePublicPaths(paths.map(path=>({path,kind:'source'})))).toThrow('PATH_COLLISION');
 expect(()=>validatePublicPaths(cmake.map(entry))).not.toThrow();
});
