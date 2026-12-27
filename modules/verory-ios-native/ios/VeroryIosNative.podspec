require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name             = 'VeroryIosNative'
  s.version          = package['version']
  s.summary          = 'iOS native modules for Verory (Auth, App Attest, Vault, Speech, BuildInfo)'
  s.description      = s.summary
  s.license          = 'PROPRIETARY'
  s.author           = 'Verory'
  s.homepage         = 'https://justspeak.app'
  s.platforms        = { :ios => '16.4' }
  s.swift_version    = '5.9'
  s.source           = { :path => '.' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'FirebaseCore'
  s.dependency 'FirebaseAuth'
  s.dependency 'GoogleSignIn'

  s.frameworks = 'AuthenticationServices', 'AVFAudio', 'DeviceCheck', 'Security', 'CryptoKit', 'StoreKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES'
  }

  s.source_files = '**/*.{h,m,swift}'
end
